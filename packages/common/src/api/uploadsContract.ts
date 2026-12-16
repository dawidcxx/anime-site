import {
  boolean,
  InferOutput,
  integer,
  minValue,
  number,
  object,
  pipe,
  regex,
  string,
} from "valibot";
import { MediaKind } from "../domain/anime/MediaFile";
import { Uuid } from "../domain/core/Uuid";
import { NonEmptyString } from "./schemas";

export const StartUploadRequest = object({
  kind: MediaKind,
  filename: NonEmptyString,
  contentType: NonEmptyString,
  sizeBytes: pipe(number(), integer(), minValue(1)),
});

export type StartUploadRequest = InferOutput<typeof StartUploadRequest>;

export const StartUploadResponse = object({
  uploadId: Uuid,
  chunkSize: pipe(number(), integer(), minValue(1)),
});

export type StartUploadResponse = InferOutput<typeof StartUploadResponse>;

export const UploadParams = object({
  uploadId: Uuid,
});

export type UploadParams = InferOutput<typeof UploadParams>;

export const ChunkParams = object({
  uploadId: Uuid,
  index: pipe(string(), regex(/^\d+$/)),
});

export type ChunkParams = InferOutput<typeof ChunkParams>;

export const ChunkUploadResponse = object({
  receivedBytes: pipe(number(), integer(), minValue(0)),
});

export type ChunkUploadResponse = InferOutput<typeof ChunkUploadResponse>;

export const CompleteUploadResponse = object({
  mediaId: Uuid,
  url: NonEmptyString,
});

export type CompleteUploadResponse = InferOutput<typeof CompleteUploadResponse>;

export const CancelUploadResponse = object({
  ok: boolean(),
});

export type CancelUploadResponse = InferOutput<typeof CancelUploadResponse>;

export const uploadsContract = {
  start: {
    method: "POST",
    path: "/uploads",
    request: StartUploadRequest,
    response: StartUploadResponse,
  },
  chunk: {
    method: "PUT",
    path: "/uploads/:uploadId/chunks/:index",
    params: ChunkParams,
    response: ChunkUploadResponse,
  },
  complete: {
    method: "POST",
    path: "/uploads/:uploadId/complete",
    params: UploadParams,
    response: CompleteUploadResponse,
  },
  cancel: {
    method: "DELETE",
    path: "/uploads/:uploadId",
    params: UploadParams,
    response: CancelUploadResponse,
  },
} as const;