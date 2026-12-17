import {
  array,
  type InferOutput,
  integer,
  minLength,
  minValue,
  nullable,
  number,
  object,
  picklist,
  pipe,
  string,
} from "valibot";
import { JsDate } from "../core/JsDate";
import { Uuid } from "../core/Uuid";
import { InfoHash } from "./SnatcherRelease";
import { SnatchTarget } from "./SnatchTarget";

export const SnatchJobStatus = picklist([
  "queued",
  "downloading",
  "processing",
  "publishing",
  "published",
  "failed",
  "cancelled",
]);
export type SnatchJobStatus = InferOutput<typeof SnatchJobStatus>;

export const SnatchJobAssignmentStatus = picklist([
  "pending",
  "processing",
  "published",
  "failed",
]);
export type SnatchJobAssignmentStatus = InferOutput<
  typeof SnatchJobAssignmentStatus
>;

export const SnatchJobAssignment = object({
  fileIndex: pipe(number(), integer(), minValue(0)),
  relativePath: pipe(string(), minLength(1)),
  seasonId: Uuid,
  episodeNumber: pipe(number(), integer(), minValue(1)),
  status: SnatchJobAssignmentStatus,
  episodeId: nullable(Uuid),
  error: nullable(pipe(string(), minLength(1))),
});
export type SnatchJobAssignment = InferOutput<typeof SnatchJobAssignment>;

export const SnatchJob = object({
  id: Uuid,
  releaseId: pipe(number(), integer(), minValue(1)),
  releaseTitle: pipe(string(), minLength(1)),
  infoHash: InfoHash,
  sizeBytes: pipe(number(), integer(), minValue(1)),
  target: SnatchTarget,
  status: SnatchJobStatus,
  downloadedBytes: pipe(number(), integer(), minValue(0)),
  error: nullable(pipe(string(), minLength(1))),
  assignments: array(SnatchJobAssignment),
  createdAt: JsDate,
  updatedAt: JsDate,
});
export type SnatchJob = InferOutput<typeof SnatchJob>;

export const SnatchJobIdParams = object({ jobId: Uuid });
export type SnatchJobIdParams = InferOutput<typeof SnatchJobIdParams>;

export const SnatchJobsResponse = object({
  jobs: array(SnatchJob),
});
export type SnatchJobsResponse = InferOutput<typeof SnatchJobsResponse>;
