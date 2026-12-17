import { type AnimeLanguage, Uuid } from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";
import { mediaFileTable } from "@/features/media/model/mediaFileTable";
import { seasonTable } from "./seasonTable";

export const episodeTable = sql.pgTable(
  "episodes",
  {
    id: sql.uuid("id").defaultRandom().primaryKey().$type<Uuid>(),
    seasonId: sql
      .uuid("season_id")
      .notNull()
      .$type<Uuid>()
      .$type<Uuid>()
      .references(() => seasonTable.id, { onDelete: "cascade" }),
    episodeNumber: sql.integer("episode_number").notNull(),
    title: sql.text("title"),
    audioLanguage: sql.text("audio_language").$type<AnimeLanguage>(),
    videoMediaId: sql
      .uuid("video_media_id")
      .notNull()
      .$type<Uuid>()
      .$type<Uuid>()
      .references(() => mediaFileTable.id),
    createdAt: sql
      .timestamp("created_at", { mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    sql
      .uniqueIndex("episodes_season_number_idx")
      .on(table.seasonId, table.episodeNumber),
  ],
);

export type DbEpisode = typeof episodeTable.$inferSelect;
