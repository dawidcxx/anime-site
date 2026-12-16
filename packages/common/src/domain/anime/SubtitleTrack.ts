import { InferOutput, minLength, object, pipe, string } from "valibot";
import { JsDate } from "../core/JsDate";
import { Uuid } from "../core/Uuid";

export const SubtitleTrack = object({
  id: Uuid,
  episodeId: Uuid,
  languageTag: pipe(string(), minLength(1)),
  label: pipe(string(), minLength(1)),
  url: pipe(string(), minLength(1)),
  createdAt: JsDate,
});

export type SubtitleTrack = InferOutput<typeof SubtitleTrack>;