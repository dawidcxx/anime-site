import { MediaKind, Uuid } from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";

export const mediaFileTable = sql.pgTable("media_files", {
  id: sql.uuid("id").defaultRandom().primaryKey().$type<Uuid>(),
  kind: sql.text("kind").$type<MediaKind>().notNull(),
  storageKey: sql.text("storage_key").notNull().unique(),
  originalName: sql.text("original_name").notNull(),
  contentType: sql.text("content_type").notNull(),
  sizeBytes: sql.bigint("size_bytes", { mode: "number" }).notNull(),
  createdAt: sql
    .timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
});

export type DbMediaFile = typeof mediaFileTable.$inferSelect;