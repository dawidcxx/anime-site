import {
  InferOutput,
  integer,
  minLength,
  minValue,
  nullable,
  number,
  object,
  pipe,
  string,
} from "valibot";
import { JsDate } from "../core/JsDate";
import { Uuid } from "../core/Uuid";
import { AnimeLanguage } from "./Anime";

export const Episode = object({
  id: Uuid,
  seasonId: Uuid,
  episodeNumber: pipe(number(), integer(), minValue(1)),
  title: nullable(pipe(string(), minLength(1))),
  audioLanguage: nullable(AnimeLanguage),
  videoUrl: nullable(pipe(string(), minLength(1))),
  createdAt: JsDate,
});

export type Episode = InferOutput<typeof Episode>;
