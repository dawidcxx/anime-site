import { MediaKind, Uuid } from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";
import { memberProfileTable } from "@/features/members/model/memberProfileTable";

export const uploadSessionTable = sql.pgTable("upload_sessions", {
  id: sql.uuid("id").defaultRandom().primaryKey().$type<Uuid>(),
  ownerMemberId: sql
    .uuid("owner_member_id")
    .notNull()
    .$type<Uuid>()
    .$type<Uuid>()
    .references(() => memberProfileTable.id, { onDelete: "cascade" }),
  kind: sql.text("kind").$type<MediaKind>().notNull(),
  originalName: sql.text("original_name").notNull(),
  contentType: sql.text("content_type").notNull(),
  totalSizeBytes: sql.bigint("total_size_bytes", { mode: "number" }).notNull(),
  createdAt: sql
    .timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
});

export type DbUploadSession = typeof uploadSessionTable.$inferSelect;