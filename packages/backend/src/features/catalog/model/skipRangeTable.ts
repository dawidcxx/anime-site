import { SkipRangeKind, Uuid } from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";
import { episodeTable } from "./episodeTable";

export const skipRangeTable = sql.pgTable(
  "skip_ranges",
  {
    id: sql.uuid("id").defaultRandom().primaryKey().$type<Uuid>(),
    episodeId: sql
      .uuid("episode_id")
      .notNull()
      .$type<Uuid>()
      .$type<Uuid>()
      .references(() => episodeTable.id, { onDelete: "cascade" }),
    kind: sql.text("kind").$type<SkipRangeKind>().notNull(),
    startSeconds: sql.doublePrecision("start_seconds").notNull(),
    endSeconds: sql.doublePrecision("end_seconds").notNull(),
    createdAt: sql
      .timestamp("created_at", { mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    sql
      .uniqueIndex("skip_ranges_episode_kind_idx")
      .on(table.episodeId, table.kind),
  ],
);

export type DbSkipRange = typeof skipRangeTable.$inferSelect;