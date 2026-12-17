import { type AnimeLanguage, type Uuid } from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";
import { mediaFileTable } from "@/features/media/model/mediaFileTable";
import { episodeTable } from "./episodeTable";

export const episodeVideoTable = sql.pgTable("episode_videos", {
  id: sql.uuid("id").defaultRandom().primaryKey().$type<Uuid>(),
  episodeId: sql
    .uuid("episode_id")
    .notNull()
    .$type<Uuid>()
    .references(() => episodeTable.id, { onDelete: "cascade" }),
  mediaFileId: sql
    .uuid("media_file_id")
    .notNull()
    .$type<Uuid>()
    .references(() => mediaFileTable.id),
  audioLanguage: sql.text("audio_language").$type<AnimeLanguage>(),
  label: sql.text("label"),
  createdAt: sql
    .timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
});

export type DbEpisodeVideo = typeof episodeVideoTable.$inferSelect;
