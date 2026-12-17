import {
  array,
  boolean,
  type InferOutput,
  integer,
  minLength,
  minValue,
  number,
  object,
  pipe,
} from "valibot";
import { Uuid } from "../domain/core/Uuid";
import { SnatchJob, SnatchJobIdParams, SnatchJobsResponse } from "../domain/snatcher/SnatchJob";
import { SnatchTarget } from "../domain/snatcher/SnatchTarget";
import { InfoHash, SnatcherRelease } from "../domain/snatcher/SnatcherRelease";
import { SnatcherStatus } from "../domain/snatcher/SnatcherStatus";
import { SnatcherTorrentsResponse } from "../domain/snatcher/SnatcherTorrent";
import { NonEmptyString } from "./schemas";

export const InspectSnatcherReleaseRequest = object({
  url: NonEmptyString,
});
export type InspectSnatcherReleaseRequest = InferOutput<
  typeof InspectSnatcherReleaseRequest
>;

export const SnatchAssignmentDraft = object({
  fileIndex: pipe(number(), integer(), minValue(0)),
  seasonId: Uuid,
  episodeNumber: pipe(number(), integer(), minValue(1)),
});
export type SnatchAssignmentDraft = InferOutput<typeof SnatchAssignmentDraft>;

export const CreateSnatchRequest = object({
  releaseId: pipe(number(), integer(), minValue(1)),
  infoHash: InfoHash,
  target: SnatchTarget,
  assignments: pipe(array(SnatchAssignmentDraft), minLength(1)),
});
export type CreateSnatchRequest = InferOutput<typeof CreateSnatchRequest>;

export const SnatchTorrentParams = object({ infoHash: InfoHash });
export type SnatchTorrentParams = InferOutput<typeof SnatchTorrentParams>;

export const SnatcherOkResponse = object({ ok: boolean() });
export type SnatcherOkResponse = InferOutput<typeof SnatcherOkResponse>;

export const snatcherContract = {
  status: {
    method: "GET",
    path: "/snatcher/status",
    response: SnatcherStatus,
  },
  inspectRelease: {
    method: "POST",
    path: "/snatcher/releases/inspect",
    request: InspectSnatcherReleaseRequest,
    response: SnatcherRelease,
  },
  listJobs: {
    method: "GET",
    path: "/snatcher/jobs",
    response: SnatchJobsResponse,
  },
  getJob: {
    method: "GET",
    path: "/snatcher/jobs/:jobId",
    params: SnatchJobIdParams,
    response: SnatchJob,
  },
  createJob: {
    method: "POST",
    path: "/snatcher/jobs",
    request: CreateSnatchRequest,
    response: SnatchJob,
  },
  cancelJob: {
    method: "POST",
    path: "/snatcher/jobs/:jobId/cancel",
    params: SnatchJobIdParams,
    response: SnatchJob,
  },
  retryJob: {
    method: "POST",
    path: "/snatcher/jobs/:jobId/retry",
    params: SnatchJobIdParams,
    response: SnatchJob,
  },
  listTorrents: {
    method: "GET",
    path: "/snatcher/torrents",
    response: SnatcherTorrentsResponse,
  },
  pauseTorrent: {
    method: "POST",
    path: "/snatcher/torrents/:infoHash/pause",
    params: SnatchTorrentParams,
    response: SnatcherOkResponse,
  },
  resumeTorrent: {
    method: "POST",
    path: "/snatcher/torrents/:infoHash/resume",
    params: SnatchTorrentParams,
    response: SnatcherOkResponse,
  },
  stopTorrent: {
    method: "POST",
    path: "/snatcher/torrents/:infoHash/stop",
    params: SnatchTorrentParams,
    response: SnatcherOkResponse,
  },
} as const;
