import {
  array,
  type InferOutput,
  integer,
  minLength,
  minValue,
  number,
  object,
  pipe,
  regex,
  string,
} from "valibot";
import { NonEmptyString } from "../../api/schemas";

export const InfoHash = pipe(string(), regex(/^[a-fA-F0-9]{40}$/));

export const SnatcherReleaseFile = object({
  index: pipe(number(), integer(), minValue(0)),
  relativePath: NonEmptyString,
  downloadPath: NonEmptyString,
  sizeBytes: pipe(number(), integer(), minValue(0)),
});
export type SnatcherReleaseFile = InferOutput<typeof SnatcherReleaseFile>;

export const SnatcherRelease = object({
  releaseId: pipe(number(), integer(), minValue(1)),
  title: NonEmptyString,
  sizeBytes: pipe(number(), integer(), minValue(1)),
  infoHash: InfoHash,
  files: pipe(array(SnatcherReleaseFile), minLength(1)),
});
export type SnatcherRelease = InferOutput<typeof SnatcherRelease>;

export const snatcherReleaseFileKind = (
  file: Pick<SnatcherReleaseFile, "relativePath">,
): "video" | "subtitle" | "other" => {
  const name = file.relativePath.toLowerCase();
  if (/\.(mkv|mp4|m4v|mov|avi|webm|ts)$/.test(name)) return "video";
  if (/\.(ass|ssa|srt|vtt)$/.test(name)) return "subtitle";
  return "other";
};
