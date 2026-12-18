import {
  InferOutput,
  minLength,
  nullable,
  object,
  picklist,
  pipe,
  string,
} from "valibot";
import { JsDate } from "../core/JsDate";
import { Uuid } from "../core/Uuid";

export const DEFAULT_ANIME_LANGUAGE = "JPY";
export const AnimeLanguage = picklist([DEFAULT_ANIME_LANGUAGE, "eng"]);
export type AnimeLanguage = InferOutput<typeof AnimeLanguage>;

export const Anime = object({
  id: Uuid,
  title: pipe(string(), minLength(1)),
  language: AnimeLanguage,
  description: nullable(string()),
  bannerImageUrl: nullable(pipe(string(), minLength(1))),
  createdAt: JsDate,
});

export type Anime = InferOutput<typeof Anime>;

export const AdminAnime = object({
  ...Anime.entries,
  romajiTitle: nullable(pipe(string(), minLength(1))),
});

export type AdminAnime = InferOutput<typeof AdminAnime>;
