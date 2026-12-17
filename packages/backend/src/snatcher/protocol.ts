import {
  boolean,
  type InferOutput,
  integer,
  minValue,
  number,
  object,
  picklist,
  pipe,
} from "valibot";
import { Uuid } from "@anime-site/common";
import { InfoHash } from "@anime-site/common";

export const statusPath = "/internal/v1/snatcher/status";
export const inspectReleasePath = "/internal/v1/snatcher/releases/inspect";
export const jobPath = "/internal/v1/snatcher/jobs/:jobId";
export const transferPath = "/internal/v1/snatcher/transfers/:infoHash";
export const torrentsPath = "/internal/v1/snatcher/torrents";
export const torrentPausePath = "/internal/v1/snatcher/torrents/:infoHash/pause";
export const torrentResumePath = "/internal/v1/snatcher/torrents/:infoHash/resume";
export const torrentStopPath = "/internal/v1/snatcher/torrents/:infoHash/stop";

export const SnatcherStatusResponse = object({ service: picklist(["snatcher"]) });
export type SnatcherStatusResponse = InferOutput<typeof SnatcherStatusResponse>;

export const InspectReleaseRequest = object({
  releaseId: pipe(number(), integer(), minValue(1)),
});
export type InspectReleaseRequest = InferOutput<typeof InspectReleaseRequest>;

export const PutSnatcherJobRequest = object({
  releaseId: pipe(number(), integer(), minValue(1)),
  infoHash: InfoHash,
});
export type PutSnatcherJobRequest = InferOutput<typeof PutSnatcherJobRequest>;

export const PutSnatcherJobResponse = object({
  jobId: Uuid,
  infoHash: InfoHash,
});
export type PutSnatcherJobResponse = InferOutput<
  typeof PutSnatcherJobResponse
>;

export const SnatcherJobParams = object({ jobId: Uuid });
export type SnatcherJobParams = InferOutput<typeof SnatcherJobParams>;

export const SnatcherTransferParams = object({ infoHash: InfoHash });
export type SnatcherTransferParams = InferOutput<
  typeof SnatcherTransferParams
>;

export const SnatcherTorrentParams = object({ infoHash: InfoHash });
export type SnatcherTorrentParams = InferOutput<
  typeof SnatcherTorrentParams
>;

export const SnatcherOkResponse = object({ ok: boolean() });
export type SnatcherOkResponse = InferOutput<typeof SnatcherOkResponse>;
