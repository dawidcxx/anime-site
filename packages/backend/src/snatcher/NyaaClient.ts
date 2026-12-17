import type { SnatcherRelease } from "@anime-site/common";
import { injectable } from "@needle-di/core";
import { Logger } from "@/lib/Logger";
import {
  SnatcherInvalidTorrentError,
  SnatcherReleaseFetchError,
  SnatcherReleaseNotFoundError,
} from "./errors";
import { parseTorrentMetainfo } from "./Metainfo";

export type NyaaReleaseData = {
  release: SnatcherRelease;
  torrentBytes: Uint8Array;
};

@injectable()
export class NyaaClient {
  constructor(private readonly fetchFn: typeof fetch = fetch) {}

  async inspect(releaseId: number): Promise<NyaaReleaseData> {
    if (!Number.isSafeInteger(releaseId) || releaseId < 1) {
      throw new SnatcherInvalidTorrentError("Release ID must be a positive integer");
    }
    const pageUrl = `https://nyaa.si/view/${releaseId}`;
    const torrentUrl = `https://nyaa.si/download/${releaseId}.torrent`;
    const [pageResponse, torrentResponse] = await Promise.all([
      this.fetchNyaa(pageUrl),
      this.fetchNyaa(torrentUrl),
    ]);
    if (pageResponse.status === 404 || torrentResponse.status === 404) {
      await pageResponse.body?.cancel();
      await torrentResponse.body?.cancel();
      throw new SnatcherReleaseNotFoundError({ releaseId });
    }
    if (!pageResponse.ok) {
      await pageResponse.body?.cancel();
      await torrentResponse.body?.cancel();
      throw new SnatcherReleaseFetchError(
        `Nyaa returned ${pageResponse.status} for release ${releaseId}`,
      );
    }
    if (!torrentResponse.ok) {
      await pageResponse.body?.cancel();
      await torrentResponse.body?.cancel();
      throw new SnatcherReleaseFetchError(
        `Nyaa returned ${torrentResponse.status} for the torrent of release ${releaseId}`,
      );
    }
    const [html, torrentBuffer] = await Promise.all([
      pageResponse.text(),
      torrentResponse.arrayBuffer(),
    ]);
    const torrentBytes = new Uint8Array(torrentBuffer);
    let parsed: ReturnType<typeof parseTorrentMetainfo>;
    try {
      parsed = parseTorrentMetainfo(torrentBytes);
    } catch (error) {
      throw new SnatcherInvalidTorrentError(
        error instanceof Error ? error.message : "Invalid torrent file",
      );
    }
    const title = extractReleaseTitle(html) ?? parsed.title;
    const release: SnatcherRelease = {
      releaseId,
      title,
      sizeBytes: parsed.sizeBytes,
      infoHash: parsed.infoHash,
      files: parsed.files,
    };
    logger.debug("Inspected Nyaa release", {
      releaseId,
      infoHash: release.infoHash,
      files: release.files.length,
    });
    return { release, torrentBytes };
  }

  private async fetchNyaa(url: string): Promise<Response> {
    try {
      return await this.fetchFn(url, {
        headers: {
          "User-Agent": "anime-site-snatcher/1.0 (+https://anime.snailcats.party)",
          Accept: "text/html,application/x-bittorrent,*/*",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      throw new SnatcherReleaseFetchError(
        error instanceof Error
          ? `Failed to reach Nyaa: ${error.message}`
          : "Failed to reach Nyaa",
      );
    }
  }
}

function extractReleaseTitle(html: string): string | null {
  const match = /<h3[^>]*class=["'][^"']*panel-title[^"']*["'][^>]*>([\s\S]*?)<\/h3>/i.exec(
    html,
  );
  if (!match?.[1]) return null;
  const text = decodeHtmlEntities(match[1].replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 0 ? text : null;
}

function decodeHtmlEntities(value: string): string {
  return value.replace(
    /&(#x?[0-9a-fA-F]+|amp|quot|apos|lt|gt|nbsp);/g,
    (match, entity: string) => {
      switch (entity) {
        case "amp":
          return "&";
        case "quot":
          return '"';
        case "apos":
          return "'";
        case "lt":
          return "<";
        case "gt":
          return ">";
        case "nbsp":
          return " ";
        default: {
          const numeric = entity.startsWith("#x") || entity.startsWith("#X")
            ? Number.parseInt(entity.slice(2), 16)
            : entity.startsWith("#")
              ? Number.parseInt(entity.slice(1), 10)
              : NaN;
          return Number.isSafeInteger(numeric) && numeric > 0
            ? String.fromCodePoint(numeric)
            : match;
        }
      }
    },
  );
}

const logger = Logger.for(NyaaClient);
