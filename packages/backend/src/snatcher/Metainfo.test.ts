import { describe, expect, test } from "bun:test";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { Config } from "@/shared/Config";
import { parseTorrentMetainfo } from "./Metainfo";
import { NyaaClient } from "./NyaaClient";
import { SnatcherService } from "./SnatcherService";
import type {
  EngineTorrent,
  TorrentEngine,
} from "./TransmissionEngine";
import { SnatcherJobConflictError } from "./errors";

function bencode(value: unknown): Uint8Array {
  if (typeof value === "number") {
    return new TextEncoder().encode(`i${value}e`);
  }
  if (typeof value === "string") {
    return bencodeBytes(new TextEncoder().encode(value));
  }
  if (value instanceof Uint8Array) {
    return bencodeBytes(value);
  }
  if (Array.isArray(value)) {
    const parts = [new TextEncoder().encode("l"), ...value.map(bencode), new TextEncoder().encode("e")];
    return concat(parts);
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    const parts: Uint8Array[] = [new TextEncoder().encode("d")];
    for (const [key, entry] of entries) {
      parts.push(bencode(key), bencode(entry));
    }
    parts.push(new TextEncoder().encode("e"));
    return concat(parts);
  }
  throw new Error("unsupported bencode value");
}

function bencodeBytes(value: Uint8Array): Uint8Array {
  return concat([
    new TextEncoder().encode(`${value.length}:`),
    value,
  ]);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((size, part) => size + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function makeTorrent() {
  return bencode({
    announce: "udp://tracker.example/announce",
    info: {
      name: "[Group] Show",
      "piece length": 16384,
      pieces: new Uint8Array(20),
      files: [
        {
          length: 1000,
          path: ["Show - 01.mkv"],
        },
        {
          length: 2000,
          path: ["Extras", "Show - 02.mkv"],
        },
      ],
    },
  });
}

describe("torrent metainfo", () => {
  test("parses file list and download paths", () => {
    const parsed = parseTorrentMetainfo(makeTorrent());
    expect(parsed.title).toBe("[Group] Show");
    expect(parsed.infoHash).toMatch(/^[a-f0-9]{40}$/);
    expect(parsed.sizeBytes).toBe(3000);
    expect(parsed.files).toEqual([
      {
        index: 0,
        relativePath: "Show - 01.mkv",
        downloadPath: "[Group] Show/Show - 01.mkv",
        sizeBytes: 1000,
      },
      {
        index: 1,
        relativePath: "Extras/Show - 02.mkv",
        downloadPath: "[Group] Show/Extras/Show - 02.mkv",
        sizeBytes: 2000,
      },
    ]);
  });

  test("rejects path traversal segments", () => {
    const bad = bencode({
      info: {
        name: "Show",
        length: 100,
        files: [{ length: 100, path: ["..", "escape.mkv"] }],
      },
    });
    expect(() => parseTorrentMetainfo(bad)).toThrow();
  });
});

class FakeEngine implements TorrentEngine {
  torrents = new Map<string, EngineTorrent>();
  added = 0;
  removedWithDelete: boolean[] = [];

  async init() {}
  async deinit() {}
  async addTorrent(bytes: Uint8Array, downloadDir: string) {
    this.added += 1;
    const parsed = parseTorrentMetainfo(bytes);
    this.torrents.set(parsed.infoHash, {
      infoHash: parsed.infoHash,
      name: parsed.title,
      status: 4,
      percentDone: 0.25,
      downloadedBytes: 750,
      uploadedBytes: 0,
      totalSize: parsed.sizeBytes,
      leftUntilDone: 2250,
      downloadSpeed: 1000,
      uploadSpeed: 0,
      ratio: 0,
      peers: 1,
      error: 0,
      errorString: "",
      files: parsed.files.map((file) => ({
        name: file.downloadPath,
        length: file.sizeBytes,
        bytesCompleted: file.index === 0 ? 750 : 0,
      })),
    });
    expect(downloadDir).toContain(parsed.infoHash);
  }
  async getTorrent(infoHash: string) {
    return this.torrents.get(infoHash) ?? null;
  }
  async listTorrents() {
    return [...this.torrents.values()];
  }
  async pause(infoHash: string) {
    const torrent = this.torrents.get(infoHash);
    if (torrent) torrent.status = 0;
  }
  async resume(infoHash: string) {
    const torrent = this.torrents.get(infoHash);
    if (torrent) torrent.status = 6;
  }
  async remove(infoHash: string, deleteLocalData: boolean) {
    this.removedWithDelete.push(deleteLocalData);
    this.torrents.delete(infoHash);
  }
}

describe("SnatcherService", () => {
  test("inspects, persists, reconciles and stops torrents idempotently", async () => {
    const root = await fs.mkdtemp(resolve(tmpdir(), "snatcher-test-"));
    try {
      const torrent = makeTorrent();
      const fetchMock = (async (input: string | URL | Request) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.includes("/view/123")) {
          return new Response(
            '<h3 class="panel-title">[Group] Show &amp; Friends</h3>',
            { status: 200 },
          );
        }
        if (url.includes("/download/123.torrent")) {
          return new Response(torrent, { status: 200 });
        }
        return new Response("not found", { status: 404 });
      }) as typeof fetch;
      const config = new Config({
        snatcherDataRoot: root,
        snatcherToken: "x".repeat(32),
      });
      const engine = new FakeEngine();
      const service = new SnatcherService(
        config,
        new NyaaClient(fetchMock),
        engine,
      );
      await service.init();
      const release = await service.inspectRelease(123);
      expect(release.title).toBe("[Group] Show & Friends");
      expect(release.files).toHaveLength(2);

      await service.putJob("job-1", {
        releaseId: 123,
        infoHash: release.infoHash,
      });
      expect(engine.added).toBe(1);
      const transfer = await service.getTransfer(release.infoHash);
      expect(transfer.state).toBe("downloading");
      expect(transfer.files[0]?.complete).toBe(false);
      expect(transfer.files[0]?.completedBytes).toBe(750);

      const live = engine.torrents.get(release.infoHash)!;
      live.status = 6;
      live.percentDone = 1;
      live.leftUntilDone = 0;
      live.files = live.files.map((file) => ({
        ...file,
        bytesCompleted: file.length,
      }));
      const complete = await service.getTransfer(release.infoHash);
      expect(complete.state).toBe("seeding");
      expect(complete.files.every((file) => file.complete)).toBe(true);

      await service.pauseTorrent(release.infoHash);
      expect((await service.getTransfer(release.infoHash)).state).toBe("paused");
      await service.resumeTorrent(release.infoHash);
      expect((await service.getTransfer(release.infoHash)).state).toBe("seeding");

      await service.stopTorrent(release.infoHash);
      expect(engine.removedWithDelete).toEqual([false]);
      const stopped = await service.getTransfer(release.infoHash);
      expect(stopped.state).toBe("stopped");
      expect(stopped.files.every((file) => file.complete)).toBe(true);
      expect((await service.listTorrents())[0]?.state).toBe("stopped");

      await expect(
        service.putJob("job-1", {
          releaseId: 124,
          infoHash: "a".repeat(40),
        }),
      ).rejects.toBeInstanceOf(SnatcherJobConflictError);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});
