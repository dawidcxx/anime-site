import { Uuid } from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";
import { episodeTable } from "@/features/catalog/model/episodeTable";
import { memberProfileTable } from "./memberProfileTable";

export const watchActivityTable = sql.pgTable(
  "watch_activities",
  {
    id: sql.uuid("id").defaultRandom().primaryKey().$type<Uuid>(),
    memberId: sql
      .uuid("member_id")
      .notNull()
      .$type<Uuid>()
      .$type<Uuid>()
      .references(() => memberProfileTable.id, { onDelete: "cascade" }),
    episodeId: sql
      .uuid("episode_id")
      .notNull()
      .$type<Uuid>()
      .$type<Uuid>()
      .references(() => episodeTable.id, { onDelete: "cascade" }),
    watchedAt: sql
      .timestamp("watched_at", { mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    sql
      .uniqueIndex("watch_activities_member_episode_idx")
      .on(table.memberId, table.episodeId),
  ],
);

export type DbWatchActivity = typeof watchActivityTable.$inferSelect;