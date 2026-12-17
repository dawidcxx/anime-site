import {
  InferOutput,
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
import { AnimeLanguage } from "./Anime";

export const EpisodeVideo = object({
  id: Uuid,
  episodeId: Uuid,
  mediaFileId: Uuid,
  audioLanguage: AnimeLanguage,
  label: nullable(pipe(string(), minLength(1))),
  sizeBytes: pipe(number(), integer(), minValue(0)),
  url: pipe(string(), minLength(1)),
  createdAt: JsDate,
});
export type EpisodeVideo = InferOutput<typeof EpisodeVideo>;

export const EncodeVideoPreset = picklist(["720p"]);
export type EncodeVideoPreset = InferOutput<typeof EncodeVideoPreset>;

export const EncodeVideoJob = object({
  id: Uuid,
  inputVideoId: Uuid,
  preset: EncodeVideoPreset,
  status: picklist(["queued", "completed", "failed"]),
  outputVideoId: nullable(Uuid),
  error: nullable(string()),
});
export type EncodeVideoJob = InferOutput<typeof EncodeVideoJob>;
