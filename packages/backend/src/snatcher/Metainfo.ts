import type { SnatcherReleaseFile } from "@anime-site/common";
import {
  bencodeDict,
  bencodeInteger,
  bencodeListNode,
  bencodeString,
  decodeBencode,
  sha1Hex,
} from "./bencode";

export type ParsedTorrent = {
  infoHash: string;
  title: string;
  sizeBytes: number;
  files: SnatcherReleaseFile[];
};

export function parseTorrentMetainfo(input: Uint8Array): ParsedTorrent {
  const root = decodeBencode(input);
  if (root.kind !== "dict") throw new Error("Torrent root must be a dictionary");
  const info = root.entries.get("info");
  if (!info || info.kind !== "dict") {
    throw new Error("Torrent metadata is missing the info dictionary");
  }
  const infoHash = sha1Hex(input.subarray(info.start, info.end));
  const nameNode = info.entries.get("name.utf-8") ?? info.entries.get("name");
  if (!nameNode) throw new Error("Torrent metadata is missing a name");
  const name = bencodeString(nameNode);
  validateSegment(name, "torrent name");

  const filesNode = info.entries.get("files");
  const files: SnatcherReleaseFile[] = [];
  if (filesNode) {
    const entries = bencodeListNode(filesNode);
    if (entries.length === 0) throw new Error("Torrent contains no files");
    entries.forEach((entry, index) => {
      const dict = bencodeDict(entry);
      const lengthNode = dict.get("length");
      if (!lengthNode) throw new Error("Torrent file entry has no length");
      const pathNode =
        dict.get("path.utf-8") ?? dict.get("path") ?? dict.get("path.utf8");
      if (!pathNode) throw new Error("Torrent file entry has no path");
      const segments = bencodeListNode(pathNode).map((segment) =>
        bencodeString(segment),
      );
      for (const segment of segments) validateSegment(segment, "path");
      if (segments.length === 0) throw new Error("Torrent file path is empty");
      files.push({
        index,
        relativePath: segments.join("/"),
        downloadPath: [name, ...segments].join("/"),
        sizeBytes: bencodeInteger(lengthNode),
      });
    });
  } else {
    const lengthNode = info.entries.get("length");
    if (!lengthNode) throw new Error("Single-file torrent has no length");
    files.push({
      index: 0,
      relativePath: name,
      downloadPath: name,
      sizeBytes: bencodeInteger(lengthNode),
    });
  }

  for (const file of files) {
    if (!Number.isSafeInteger(file.sizeBytes) || file.sizeBytes < 0) {
      throw new Error("Torrent contains an invalid file size");
    }
    validateRelativePath(file.downloadPath);
  }
  const sizeBytes = files.reduce((total, file) => total + file.sizeBytes, 0);
  if (sizeBytes <= 0) throw new Error("Torrent contains no data");

  return { infoHash, title: name, sizeBytes, files };
}

export function torrentBodyFromBase64(base64: string): Uint8Array {
  const normalized = base64.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    throw new Error("Invalid base64 torrent payload");
  }
  return new Uint8Array(Buffer.from(normalized, "base64"));
}

export function parseTorrentInfoHashFromMetainfo(
  input: Uint8Array,
): string | null {
  try {
    return parseTorrentMetainfo(input).infoHash;
  } catch {
    return null;
  }
}

export function validateDownloadPath(path: string): boolean {
  return validateRelativePath(path);
}

function validateSegment(segment: string, label: string): void {
  if (
    !segment ||
    segment === "." ||
    segment === ".." ||
    segment.includes("/") ||
    segment.includes("\\") ||
    segment.includes("\0")
  ) {
    throw new Error(`Torrent contains an invalid ${label} segment`);
  }
}

function validateRelativePath(path: string): boolean {
  if (!path || path.startsWith("/") || path.includes("\\") || path.includes("\0")) {
    throw new Error("Torrent contains an invalid download path");
  }
  for (const segment of path.split("/")) validateSegment(segment, "path");
  return true;
}
