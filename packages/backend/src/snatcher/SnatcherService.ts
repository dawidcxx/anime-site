import * as fs from "node:fs/promises";
import { resolve } from "node:path";
import {
  type SnatcherRelease,
  type SnatcherTorrent,
  type SnatcherTorrentState,
  type SnatcherTransfer,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { Logger } from "@/lib/Logger";
import { Config } from "@/shared/Config";
import type { OnDeinit } from "@/shared/OnDeinit";
import type { OnInit } from "@/shared/OnInit";
import {
  SnatcherInvalidTorrentError,
  SnatcherJobConflictError,
  SnatcherTorrentNotFoundError,
  SnatcherTorrentStoppedError,
} from "./errors";
import { NyaaClient, type NyaaReleaseData } from "./NyaaClient";
import {
  type SnatcherStateStore,
  type StoredSnatcherTorrent,
  SnatcherStateStore as Store,
} from "./SnatcherStateStore";
import {
  type EngineTorrent,
  TransmissionEngine,
  type TorrentEngine,
} from "./TransmissionEngine";

type CachedRelease = {
  data: NyaaReleaseData;
  expiresAt: number;
};

@injectable()
export class SnatcherService implements OnInit, OnDeinit {
  private readonly store: SnatcherStateStore;
  private readonly releaseCache = new Map<number, CachedRelease>();

  constructor(
    private readonly config: Config = inject(Config),
    private readonly nyaa: NyaaClient = inject(NyaaClient),
    private readonly engine: TorrentEngine = inject(TransmissionEngine),
  ) {
    this.store = new Store(this.config.snatcherDataRoot);
  }

  async init(): Promise<void> {
    await this.store.load();
    await this.engine.init();
  }

  async deinit(): Promise<void> {
    await this.store.save().catch((error) => {
      logger.error("Failed to persist snatcher state", { error });
    });
    await this.engine.deinit();
  }

  async inspectRelease(releaseId: number): Promise<SnatcherRelease> {
    const data = await this.fetchRelease(releaseId);
    return data.release;
  }

  async putJob(
    jobId: string,
    input: { releaseId: number; infoHash: string },
  ): Promise<{ jobId: string; infoHash: string }> {
    const infoHash = input.infoHash.toLowerCase();
    const existingJob = this.store.getJob(jobId);
    if (
      existingJob &&
      (existingJob.releaseId !== input.releaseId ||
        existingJob.infoHash !== infoHash)
    ) {
      throw new SnatcherJobConflictError(
        `Snatcher job '${jobId}' already refers to another release`,
      );
    }
    const data = await this.fetchRelease(input.releaseId);
    if (data.release.infoHash.toLowerCase() !== infoHash) {
      throw new SnatcherInvalidTorrentError(
        "The inspected release info hash does not match the requested info hash",
      );
    }

    const now = new Date().toISOString();
    if (!existingJob) {
      this.store.setJob({
        jobId,
        releaseId: input.releaseId,
        infoHash,
        createdAt: now,
      });
    }

    let torrent = this.store.getTorrent(infoHash);
    const wasStopped = torrent?.stopped ?? false;
    if (!torrent) {
      torrent = {
        infoHash,
        releaseId: input.releaseId,
        title: data.release.title,
        sizeBytes: data.release.sizeBytes,
        files: data.release.files,
        stopped: false,
        createdAt: now,
        updatedAt: now,
      };
    } else {
      torrent = {
        ...torrent,
        title: data.release.title,
        sizeBytes: data.release.sizeBytes,
        files: data.release.files,
        stopped: false,
        updatedAt: now,
      };
    }
    this.store.setTorrent(torrent);
    await this.store.save();

    const existingTransfer = await this.engine.getTorrent(infoHash);
    if (!existingTransfer || wasStopped) {
      await this.engine.addTorrent(
        data.torrentBytes,
        this.downloadDir(infoHash),
      );
    }
    return { jobId, infoHash };
  }

  async getTransfer(infoHash: string): Promise<SnatcherTransfer> {
    const normalized = infoHash.toLowerCase();
    const stored = this.store.getTorrent(normalized);
    if (!stored) {
      throw new SnatcherTorrentNotFoundError({ infoHash: normalized });
    }
    const live = await this.ensureLiveTorrent(stored);
    const torrent = this.toTorrent(stored, live);
    const files = stored.files.map((file) => {
      const engineFile = live?.files[file.index];
      if (stored.stopped || !engineFile) {
        const completedBytes = stored.stopped
          ? (stored.snapshot?.fileCompletedBytes[file.index] ??
            (live ? engineFile?.bytesCompleted : 0) ??
            0)
          : 0;
        return {
          ...file,
          completedBytes: Math.min(file.sizeBytes, completedBytes),
          complete: completedBytes >= file.sizeBytes,
        };
      }
      const completedBytes = Math.min(
        file.sizeBytes,
        engineFile.bytesCompleted,
      );
      return {
        ...file,
        completedBytes,
        complete: completedBytes >= file.sizeBytes,
      };
    });
    return { ...torrent, files };
  }

  async listTorrents(): Promise<SnatcherTorrent[]> {
    const stored = this.store.listTorrents();
    const liveTorrents = await this.engine.listTorrents();
    const byHash = new Map(
      liveTorrents.map((torrent) => [torrent.infoHash, torrent]),
    );
    return stored.map((torrent) =>
      this.toTorrent(torrent, byHash.get(torrent.infoHash) ?? null),
    );
  }

  async pauseTorrent(infoHash: string): Promise<void> {
    const stored = this.requireTorrent(infoHash);
    if (stored.stopped) throw new SnatcherTorrentStoppedError();
    await this.engine.pause(stored.infoHash);
  }

  async resumeTorrent(infoHash: string): Promise<void> {
    const stored = this.requireTorrent(infoHash);
    if (stored.stopped) throw new SnatcherTorrentStoppedError();
    await this.engine.resume(stored.infoHash);
  }

  async stopTorrent(infoHash: string): Promise<void> {
    const stored = this.requireTorrent(infoHash);
    if (stored.stopped) return;
    const live = await this.engine.getTorrent(stored.infoHash);
    const snapshot = live
      ? {
          downloadedBytes: downloadedBytes(live),
          uploadedBytes: live.uploadedBytes,
          ratio: Math.max(0, live.ratio),
          peers: live.peers,
          fileCompletedBytes: stored.files.map(
            (file) => live.files[file.index]?.bytesCompleted ?? 0,
          ),
        }
      : stored.snapshot;
    await this.engine.remove(stored.infoHash, false);
    this.store.setTorrent({
      ...stored,
      stopped: true,
      updatedAt: new Date().toISOString(),
      ...(snapshot ? { snapshot } : {}),
    });
    await this.store.save();
  }

  private requireTorrent(infoHash: string): StoredSnatcherTorrent {
    const stored = this.store.getTorrent(infoHash.toLowerCase());
    if (!stored) {
      throw new SnatcherTorrentNotFoundError({ infoHash });
    }
    return stored;
  }

  private async ensureLiveTorrent(
    stored: StoredSnatcherTorrent,
  ): Promise<EngineTorrent | null> {
    if (stored.stopped) return null;
    const live = await this.engine.getTorrent(stored.infoHash);
    if (live) return live;
    const torrentBytes = await this.readCachedTorrent(stored.infoHash);
    if (!torrentBytes) return null;
    await this.engine.addTorrent(
      torrentBytes,
      this.downloadDir(stored.infoHash),
    );
    return this.engine.getTorrent(stored.infoHash);
  }

  private toTorrent(
    stored: StoredSnatcherTorrent,
    live: EngineTorrent | null,
  ): SnatcherTorrent {
    if (stored.stopped) {
      const snapshot = stored.snapshot;
      return {
        infoHash: stored.infoHash,
        releaseId: stored.releaseId,
        title: stored.title,
        sizeBytes: stored.sizeBytes,
        downloadedBytes: Math.min(
          stored.sizeBytes,
          snapshot?.downloadedBytes ?? 0,
        ),
        uploadedBytes: snapshot?.uploadedBytes ?? 0,
        downloadSpeed: 0,
        uploadSpeed: 0,
        ratio: snapshot?.ratio ?? 0,
        peers: 0,
        state: "stopped",
        error: null,
      };
    }

    if (!live) {
      return {
        infoHash: stored.infoHash,
        releaseId: stored.releaseId,
        title: stored.title,
        sizeBytes: stored.sizeBytes,
        downloadedBytes: 0,
        uploadedBytes: 0,
        downloadSpeed: 0,
        uploadSpeed: 0,
        ratio: 0,
        peers: 0,
        state: "paused",
        error: null,
      };
    }

    const state: SnatcherTorrentState =
      live.error !== 0
        ? "error"
        : live.status === 0
          ? "paused"
          : live.status === 1 || live.status === 2
            ? "checking"
            : live.status === 3 || live.status === 4
              ? "downloading"
              : live.status === 5 || live.status === 6
                ? "seeding"
                : "paused";
    const hasKnownRatio = Number.isFinite(live.ratio) && live.ratio >= 0;
    return {
      infoHash: stored.infoHash,
      releaseId: stored.releaseId,
      title: stored.title,
      sizeBytes: stored.sizeBytes,
      downloadedBytes: downloadedBytes(live),
      uploadedBytes: live.uploadedBytes,
      downloadSpeed: live.downloadSpeed,
      uploadSpeed: live.uploadSpeed,
      ratio: hasKnownRatio ? live.ratio : 0,
      peers: live.peers,
      state,
      error:
        live.error !== 0
          ? live.errorString || `Transmission error ${live.error}`
          : null,
    };
  }

  private async fetchRelease(releaseId: number): Promise<NyaaReleaseData> {
    const cached = this.releaseCache.get(releaseId);
    if (cached && cached.expiresAt > Date.now()) return cached.data;
    const data = await this.nyaa.inspect(releaseId);
    this.releaseCache.set(releaseId, { data, expiresAt: Date.now() + 300_000 });
    if (this.releaseCache.size > 50) {
      const firstKey = this.releaseCache.keys().next().value;
      if (firstKey !== undefined) this.releaseCache.delete(firstKey);
    }
    await this.cacheTorrent(data.release.infoHash, data.torrentBytes);
    return data;
  }

  private async cacheTorrent(
    infoHash: string,
    torrentBytes: Uint8Array,
  ): Promise<void> {
    const dir = resolve(this.config.snatcherDataRoot, "torrents");
    await fs.mkdir(dir, { recursive: true });
    const path = resolve(dir, `${infoHash.toLowerCase()}.torrent`);
    try {
      await fs.access(path);
    } catch {
      await fs.writeFile(path, torrentBytes);
    }
  }

  private async readCachedTorrent(
    infoHash: string,
  ): Promise<Uint8Array | null> {
    try {
      const data = await fs.readFile(
        resolve(
          this.config.snatcherDataRoot,
          "torrents",
          `${infoHash.toLowerCase()}.torrent`,
        ),
      );
      return new Uint8Array(data);
    } catch {
      return null;
    }
  }

  private downloadDir(infoHash: string): string {
    return resolve(this.config.snatcherDownloadRoot, infoHash.toLowerCase());
  }
}

function downloadedBytes(live: EngineTorrent): number {
  return Math.min(
    live.totalSize,
    Math.max(0, live.totalSize - live.leftUntilDone),
  );
}

const logger = Logger.for(SnatcherService);
