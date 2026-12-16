import { Uuid } from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";
import { mediaFileTable } from "@/features/media/model/mediaFileTable";
import { episodeTable } from "./episodeTable";

export const subtitleTrackTable = sql.pgTable("subtitle_tracks", {
  id: sql.uuid("id").defaultRandom().primaryKey().$type<Uuid>(),
  episodeId: sql
    .uuid("episode_id")
    .notNull()
    .$type<Uuid>()
    .$type<Uuid>()
    .references(() => episodeTable.id, { onDelete: "cascade" }),
  languageTag: sql.text("language_tag").notNull(),
  label: sql.text("label").notNull(),
  mediaId: sql
    .uuid("media_id")
    .notNull()
    .$type<Uuid>()
    .$type<Uuid>()
    .references(() => mediaFileTable.id),
  createdAt: sql
    .timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
});

export type DbSubtitleTrack = typeof subtitleTrackTable.$inferSelect;