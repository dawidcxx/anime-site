import {
  InferOutput,
  minLength,
  nullable,
  object,
  pipe,
  string,
} from "valibot";
import { JsDate } from "../core/JsDate";
import { Uuid } from "../core/Uuid";

export const Anime = object({
  id: Uuid,
  title: pipe(string(), minLength(1)),
  description: nullable(string()),
  bannerImageUrl: nullable(pipe(string(), minLength(1))),
  createdAt: JsDate,
});

export type Anime = InferOutput<typeof Anime>;