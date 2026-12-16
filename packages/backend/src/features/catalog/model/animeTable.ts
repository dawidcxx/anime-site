import { Uuid } from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";

export const animeTable = sql.pgTable("anime", {
  id: sql.uuid("id").defaultRandom().primaryKey().$type<Uuid>(),
  title: sql.text("title").notNull(),
  createdAt: sql
    .timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
});

export type DbAnime = typeof animeTable.$inferSelect;