import { Uuid } from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";
import { episodeTable } from "@/features/catalog/model/episodeTable";
import { memberProfileTable } from "@/features/members/model/memberProfileTable";

export const episodeCommentTable = sql.pgTable("episode_comments", {
  id: sql.uuid("id").defaultRandom().primaryKey().$type<Uuid>(),
  episodeId: sql
    .uuid("episode_id")
    .notNull()
    .$type<Uuid>()
    .$type<Uuid>()
    .references(() => episodeTable.id, { onDelete: "cascade" }),
  authorId: sql
    .uuid("author_id")
    .notNull()
    .$type<Uuid>()
    .$type<Uuid>()
    .references(() => memberProfileTable.id, { onDelete: "cascade" }),
  body: sql.text("body").notNull(),
  parentCommentId: sql
    .uuid("parent_comment_id")
    .$type<Uuid>()
    .references((): sql.AnyPgColumn => episodeCommentTable.id, {
      onDelete: "cascade",
    }),
  createdAt: sql
    .timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
});

export type DbEpisodeComment = typeof episodeCommentTable.$inferSelect;