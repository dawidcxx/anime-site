import { Uuid } from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";
import { mediaFileTable } from "@/features/media/model/mediaFileTable";
import { animeTable } from "./animeTable";

export const seasonTable = sql.pgTable(
  "seasons",
  {
    id: sql.uuid("id").defaultRandom().primaryKey().$type<Uuid>(),
    animeId: sql
      .uuid("anime_id")
      .notNull()
      .$type<Uuid>()
      .$type<Uuid>()
      .references(() => animeTable.id, { onDelete: "cascade" }),
    seasonNumber: sql.integer("season_number").notNull(),
    displayTitle: sql.text("display_title"),
    description: sql.text("description").notNull(),
    coverMediaId: sql
      .uuid("cover_media_id")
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
      .uniqueIndex("seasons_anime_number_idx")
      .on(table.animeId, table.seasonNumber),
  ],
);

export type DbSeason = typeof seasonTable.$inferSelect;