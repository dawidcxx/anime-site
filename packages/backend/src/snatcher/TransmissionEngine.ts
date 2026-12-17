import * as fs from "node:fs/promises";
import { resolve } from "node:path";
import { inject, injectable } from "@needle-di/core";
import { Logger } from "@/lib/Logger";
import { Config } from "@/shared/Config";
import type { OnDeinit } from "@/shared/OnDeinit";
import type { OnInit } from "@/shared/OnInit";
import { SnatcherEngineUnavailableError } from "./errors";

export type EngineTorrentFile = {
  name: string;
  length: number;
  bytesCompleted: number;
};

export type EngineTorrent = {
  infoHash: string;
  name: string;
  status: number;
  percentDone: number;
  downloadedBytes: number;
  uploadedBytes: number;
  totalSize: number;
  leftUntilDone: number;
  downloadSpeed: number;
  uploadSpeed: number;
  ratio: number;
  peers: number;
  error: number;
  errorString: string;
  files: EngineTorrentFile[];
};

export interface TorrentEngine {
  init(): Promise<void>;
  deinit(): Promise<void>;
  addTorrent(torrentBytes: Uint8Array, downloadDir: string): Promise<void>;
  getTorrent(infoHash: string): Promise<EngineTorrent | null>;
  listTorrents(): Promise<EngineTorrent[]>;
  pause(infoHash: string): Promise<void>;
  resume(infoHash: string): Promise<void>;
  remove(infoHash: string, deleteLocalData: boolean): Promise<void>;
}

@injectable()
export class TransmissionEngine implements TorrentEngine, OnInit, OnDeinit {
  private process: ReturnType<typeof Bun.spawn> | null = null;
  private sessionId: string | null = null;
  private starting: Promise<void> | null = null;
  private stopped = false;

  private get rpcUrl() {
    return `http://127.0.0.1:${this.config.snatcherTransmissionRpcPort}/transmission/rpc`;
  }

  private get configDir() {
    return resolve(this.config.snatcherDataRoot, "transmission");
  }

  constructor(private readonly config: Config = inject(Config)) {}

  async init(): Promise<void> {
    if (this.process) return;
    this.stopped = false;
    const dataRoot = resolve(this.config.snatcherDataRoot);
    const downloadDir = resolve(this.config.snatcherDownloadRoot);
    const incompleteDir = resolve(dataRoot, "incomplete");
    const configDir = this.configDir;
    await Promise.all([
      fs.mkdir(downloadDir, { recursive: true }),
      fs.mkdir(incompleteDir, { recursive: true }),
      fs.mkdir(configDir, { recursive: true }),
      fs.mkdir(resolve(dataRoot, "torrents"), { recursive: true }),
    ]);
    await fs.writeFile(
      resolve(configDir, "settings.json"),
      JSON.stringify(
        {
          dht_enabled: true,
          download_dir: downloadDir,
          download_queue_enabled: false,
          incomplete_dir: incompleteDir,
          incomplete_dir_enabled: true,
          lpd_enabled: false,
          peer_port: this.config.snatcherPeerPort,
          pex_enabled: true,
          port_forwarding_enabled: false,
          preallocation: 1,
          ratio_limit_enabled: false,
          rpc_authentication_required: false,
          rpc_bind_address: "127.0.0.1",
          rpc_enabled: true,
          rpc_host_whitelist_enabled: false,
          rpc_port: this.config.snatcherTransmissionRpcPort,
          rpc_whitelist_enabled: false,
          seed_queue_enabled: false,
          start_added_torrents: true,
          start_paused: false,
          trash_original_torrent_files: false,
          watch_dir_enabled: false,
        },
        null,
        2,
      ),
    );

    const child = Bun.spawn(
      [
        "transmission-daemon",
        "-f",
        "-g",
        configDir,
        "-T",
        "-p",
        String(this.config.snatcherTransmissionRpcPort),
        "-P",
        String(this.config.snatcherPeerPort),
        "--no-portmap",
        "--log-level=warn",
      ],
      {
        stdout: "ignore",
        stderr: "pipe",
        env: { ...process.env, TRANSMISSION_WEB_HOME: "" },
      },
    );
    this.process = child;
    this.starting = this.startRpc(child);
    try {
      await this.starting;
      logger.info("Transmission engine started", {
        rpcPort: this.config.snatcherTransmissionRpcPort,
        peerPort: this.config.snatcherPeerPort,
      });
    } catch (error) {
      this.process = null;
      child.kill();
      throw error;
    }
  }

  async deinit(): Promise<void> {
    this.stopped = true;
    const child = this.process;
    this.process = null;
    this.sessionId = null;
    this.starting = null;
    if (!child) return;
    child.kill("SIGTERM");
    await Promise.race([
      child.exited,
      new Promise((resolvePromise) => setTimeout(resolvePromise, 5_000)),
    ]);
    if (child.exitCode === null) child.kill("SIGKILL");
  }

  async addTorrent(
    torrentBytes: Uint8Array,
    downloadDir: string,
  ): Promise<void> {
    await fs.mkdir(downloadDir, { recursive: true });
    const result = await this.rpc("torrent-add", {
      metainfo: Buffer.from(torrentBytes).toString("base64"),
      "download-dir": downloadDir,
      paused: false,
    });
    if (typeof result === "object" && result !== null) {
      const added = result as Record<string, unknown>;
      const duplicate =
        added["torrent-duplicate"] ?? added["torrent_duplicate"];
      if (duplicate) {
        return;
      }
    }
  }

  async getTorrent(infoHash: string): Promise<EngineTorrent | null> {
    const torrents = await this.listTorrents();
    return torrents.find((torrent) => torrent.infoHash === infoHash) ?? null;
  }

  async listTorrents(): Promise<EngineTorrent[]> {
    const result = await this.rpc("torrent-get", {
      fields: [
        "hashString",
        "name",
        "status",
        "percentDone",
        "downloadedEver",
        "uploadedEver",
        "totalSize",
        "leftUntilDone",
        "rateDownload",
        "rateUpload",
        "uploadRatio",
        "peersConnected",
        "error",
        "errorString",
        "files",
      ],
    });
    const torrents = Array.isArray(result?.torrents)
      ? (result.torrents as Record<string, unknown>[])
      : [];
    return torrents.map(mapEngineTorrent);
  }

  async pause(infoHash: string): Promise<void> {
    await this.rpc("torrent-stop", { ids: [infoHash] });
  }

  async resume(infoHash: string): Promise<void> {
    await this.rpc("torrent-start", { ids: [infoHash] });
  }

  async remove(
    infoHash: string,
    deleteLocalData: boolean,
  ): Promise<void> {
    await this.rpc("torrent-remove", {
      ids: [infoHash],
      "delete-local-data": deleteLocalData,
    });
  }

  private async startRpc(child: ReturnType<typeof Bun.spawn>): Promise<void> {
    const deadline = Date.now() + 15_000;
    let lastError: unknown = null;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        const stderr = child.stderr
          ? await new Response(child.stderr as ReadableStream).text().catch(() => "")
          : "";
        throw new SnatcherEngineUnavailableError(
          `Transmission exited during startup${stderr.trim() ? `: ${stderr.trim()}` : ""}`,
        );
      }
      try {
        const response = await fetch(this.rpcUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ method: "session-get" }),
          signal: AbortSignal.timeout(500),
        });
        if (response.status === 409) {
          const sid = response.headers.get("x-transmission-session-id");
          await response.body?.cancel();
          await this.callRpc("session-get", {}, sid);
          return;
        }
        if (response.ok) {
          await response.body?.cancel();
          return;
        }
        await response.body?.cancel();
      } catch (error) {
        lastError = error;
      }
      await Bun.sleep(150);
    }
    throw new SnatcherEngineUnavailableError(
      `Transmission RPC did not become ready: ${
        lastError instanceof Error ? lastError.message : "timeout"
      }`,
    );
  }

  private async rpc(
    method: string,
    args: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> {
    if (!this.process || this.process.exitCode !== null) {
      if (!this.stopped) await this.init();
    }
    if (this.starting) await this.starting;
    return this.callRpc(method, args, this.sessionId);
  }

  private async callRpc(
    method: string,
    args: Record<string, unknown>,
    sessionId: string | null,
  ): Promise<Record<string, unknown>> {
    const request = async (sid: string | null) =>
      fetch(this.rpcUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(sid ? { "x-transmission-session-id": sid } : {}),
        },
        body: JSON.stringify({ method, arguments: args }),
        signal: AbortSignal.timeout(10_000),
      });
    let response: Response;
    try {
      response = await request(sessionId);
      if (response.status === 409) {
        const nextSid = response.headers.get("x-transmission-session-id");
        await response.body?.cancel();
        if (!nextSid) {
          throw new SnatcherEngineUnavailableError(
            "Transmission did not provide a session ID",
          );
        }
        this.sessionId = nextSid;
        response = await request(nextSid);
      }
    } catch (error) {
      if (error instanceof SnatcherEngineUnavailableError) throw error;
      throw new SnatcherEngineUnavailableError(
        error instanceof Error
          ? `Transmission RPC failed: ${error.message}`
          : "Transmission RPC failed",
      );
    }
    let body: Record<string, unknown>;
    try {
      body = (await response.json()) as Record<string, unknown>;
    } catch {
      throw new SnatcherEngineUnavailableError(
        `Transmission returned an invalid response (${response.status})`,
      );
    }
    if (!response.ok || body.result !== "success") {
      throw new SnatcherEngineUnavailableError(
        `Transmission ${method} failed: ${String(body.result ?? response.status)}`,
      );
    }
    const result = body.arguments;
    return typeof result === "object" && result !== null
      ? (result as Record<string, unknown>)
      : {};
  }
}

function mapEngineTorrent(row: Record<string, unknown>): EngineTorrent {
  const files = Array.isArray(row.files)
    ? (row.files as Record<string, unknown>[]).map((file) => ({
        name: String(file.name ?? ""),
        length: numberOr(file.length, 0),
        bytesCompleted: numberOr(file.bytesCompleted, 0),
      }))
    : [];
  return {
    infoHash: String(row.hashString ?? "").toLowerCase(),
    name: String(row.name ?? ""),
    status: numberOr(row.status, 0),
    percentDone: numberOr(row.percentDone, 0),
    downloadedBytes: numberOr(row.downloadedEver, 0),
    uploadedBytes: numberOr(row.uploadedEver, 0),
    totalSize: numberOr(row.totalSize, 0),
    leftUntilDone: numberOr(row.leftUntilDone, 0),
    downloadSpeed: numberOr(row.rateDownload, 0),
    uploadSpeed: numberOr(row.rateUpload, 0),
    ratio: Math.max(0, numberOr(row.uploadRatio, 0)),
    peers: numberOr(row.peersConnected, 0),
    error: numberOr(row.error, 0),
    errorString: String(row.errorString ?? ""),
    files,
  };
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : fallback;
}

const logger = Logger.for(TransmissionEngine);
