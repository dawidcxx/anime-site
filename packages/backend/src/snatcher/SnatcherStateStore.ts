import * as fs from "node:fs/promises";
import { resolve } from "node:path";
import type { SnatcherReleaseFile } from "@anime-site/common";

export type StoredSnatcherJob = {
  jobId: string;
  releaseId: number;
  infoHash: string;
  createdAt: string;
};

export type StoredTorrentSnapshot = {
  downloadedBytes: number;
  uploadedBytes: number;
  ratio: number;
  peers: number;
  fileCompletedBytes: number[];
};

export type StoredSnatcherTorrent = {
  infoHash: string;
  releaseId: number;
  title: string;
  sizeBytes: number;
  files: SnatcherReleaseFile[];
  stopped: boolean;
  createdAt: string;
  updatedAt: string;
  snapshot?: StoredTorrentSnapshot;
};

type SnatcherState = {
  jobs: Record<string, StoredSnatcherJob>;
  torrents: Record<string, StoredSnatcherTorrent>;
};

export class SnatcherStateStore {
  private state: SnatcherState = { jobs: {}, torrents: {} };
  private saveChain = Promise.resolve();
  private readonly statePath: string;

  constructor(dataRoot: string) {
    this.statePath = resolve(dataRoot, "state.json");
  }

  async load(): Promise<void> {
    await fs.mkdir(resolve(this.statePath, ".."), { recursive: true });
    try {
      const raw = await fs.readFile(this.statePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<SnatcherState>;
      this.state = {
        jobs:
          parsed.jobs && typeof parsed.jobs === "object" ? parsed.jobs : {},
        torrents:
          parsed.torrents && typeof parsed.torrents === "object"
            ? parsed.torrents
            : {},
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        this.state = { jobs: {}, torrents: {} };
        return;
      }
      throw error;
    }
  }

  getJob(jobId: string): StoredSnatcherJob | undefined {
    return this.state.jobs[jobId];
  }

  setJob(job: StoredSnatcherJob): void {
    this.state.jobs[job.jobId] = job;
  }

  getTorrent(infoHash: string): StoredSnatcherTorrent | undefined {
    return this.state.torrents[infoHash.toLowerCase()];
  }

  setTorrent(torrent: StoredSnatcherTorrent): void {
    this.state.torrents[torrent.infoHash.toLowerCase()] = torrent;
  }

  listTorrents(): StoredSnatcherTorrent[] {
    return Object.values(this.state.torrents).sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt),
    );
  }

  async save(): Promise<void> {
    const next = this.saveChain.then(async () => {
      const tempPath = `${this.statePath}.${process.pid}.tmp`;
      await fs.writeFile(tempPath, JSON.stringify(this.state, null, 2));
      await fs.rename(tempPath, this.statePath);
    });
    this.saveChain = next.catch(() => {});
    await next;
  }

  async flush(): Promise<void> {
    await this.saveChain;
  }
}
