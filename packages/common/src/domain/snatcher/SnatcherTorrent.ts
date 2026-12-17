import {
  array,
  boolean,
  type InferOutput,
  integer,
  intersect,
  minLength,
  minValue,
  nullable,
  number,
  object,
  picklist,
  pipe,
  string,
} from "valibot";
import { InfoHash, SnatcherReleaseFile } from "./SnatcherRelease";

export const SnatcherTorrentState = picklist([
  "checking",
  "downloading",
  "seeding",
  "paused",
  "stopped",
  "error",
]);
export type SnatcherTorrentState = InferOutput<typeof SnatcherTorrentState>;

export const SnatcherTorrent = object({
  infoHash: InfoHash,
  releaseId: pipe(number(), integer(), minValue(1)),
  title: pipe(string(), minLength(1)),
  sizeBytes: pipe(number(), integer(), minValue(1)),
  downloadedBytes: pipe(number(), integer(), minValue(0)),
  uploadedBytes: pipe(number(), integer(), minValue(0)),
  downloadSpeed: pipe(number(), minValue(0)),
  uploadSpeed: pipe(number(), minValue(0)),
  ratio: pipe(number(), minValue(0)),
  peers: pipe(number(), integer(), minValue(0)),
  state: SnatcherTorrentState,
  error: nullable(pipe(string(), minLength(1))),
});
export type SnatcherTorrent = InferOutput<typeof SnatcherTorrent>;

export const SnatcherTransfer = intersect([
  SnatcherTorrent,
  object({
    files: array(
      intersect([
        SnatcherReleaseFile,
        object({
          completedBytes: pipe(number(), integer(), minValue(0)),
          complete: boolean(),
        }),
      ]),
    ),
  }),
]);
export type SnatcherTransfer = InferOutput<typeof SnatcherTransfer>;

export const SnatcherTransferResponse = SnatcherTransfer;
export type SnatcherTransferResponse = SnatcherTransfer;

export const SnatcherTorrentsResponse = object({
  torrents: array(SnatcherTorrent),
});
export type SnatcherTorrentsResponse = InferOutput<
  typeof SnatcherTorrentsResponse
>;
