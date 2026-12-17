import type { Uuid } from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";
import { seasonTable } from "@/features/catalog/model/seasonTable";
import { snatchJobTable } from "./snatchJobTable";

export const snatchReservationTable = sql.pgTable(
  "snatch_reservations",
  {
    jobId: sql
      .uuid("job_id")
      .notNull()
      .$type<Uuid>()
      .references(() => snatchJobTable.id, { onDelete: "cascade" }),
    seasonId: sql
      .uuid("season_id")
      .notNull()
      .$type<Uuid>()
      .references(() => seasonTable.id, { onDelete: "cascade" }),
    episodeNumber: sql.integer("episode_number").notNull(),
    createdAt: sql
      .timestamp("created_at", { mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    sql.primaryKey({
      name: "snatch_reservations_pk",
      columns: [table.seasonId, table.episodeNumber],
    }),
  ],
);

export type DbSnatchReservation = typeof snatchReservationTable.$inferSelect;
