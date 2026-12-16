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

export const Season = object({
  id: Uuid,
  animeId: Uuid,
  seasonNumber: pipe(number(), integer(), minValue(1)),
  displayTitle: nullable(pipe(string(), minLength(1))),
  description: pipe(string(), minLength(1)),
  coverImageUrl: pipe(string(), minLength(1)),
  createdAt: JsDate,
});

export type Season = InferOutput<typeof Season>;