import {
  type AnimeLanguage,
  DEFAULT_ANIME_LANGUAGE,
  Uuid,
} from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";
import { mediaFileTable } from "@/features/media/model/mediaFileTable";

export const animeTable = sql.pgTable("anime", {
  id: sql.uuid("id").defaultRandom().primaryKey().$type<Uuid>(),
  title: sql.text("title").notNull(),
  romajiTitle: sql.text("romaji_title"),
  language: sql
    .text("language")
    .$type<AnimeLanguage>()
    .notNull()
    .default(DEFAULT_ANIME_LANGUAGE),
  description: sql.text("description"),
  bannerMediaId: sql
    .uuid("banner_media_id")
    .$type<Uuid>()
    .references(() => mediaFileTable.id),
  createdAt: sql
    .timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
});

export type DbAnime = typeof animeTable.$inferSelect;
