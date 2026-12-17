import type {
  SnatchJobAssignmentStatus,
  Uuid,
} from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";
import { episodeTable } from "@/features/catalog/model/episodeTable";
import { seasonTable } from "@/features/catalog/model/seasonTable";
import { snatchJobTable } from "./snatchJobTable";

export const snatchJobAssignmentTable = sql.pgTable(
  "snatch_job_assignments",
  {
    id: sql.uuid("id").defaultRandom().primaryKey(),
    jobId: sql
      .uuid("job_id")
      .notNull()
      .$type<Uuid>()
      .references(() => snatchJobTable.id, { onDelete: "cascade" }),
    fileIndex: sql.integer("file_index").notNull(),
    relativePath: sql.text("relative_path").notNull(),
    seasonId: sql
      .uuid("season_id")
      .notNull()
      .$type<Uuid>()
      .references(() => seasonTable.id, { onDelete: "cascade" }),
    episodeNumber: sql.integer("episode_number").notNull(),
    status: sql
      .text("status")
      .$type<SnatchJobAssignmentStatus>()
      .notNull(),
    episodeId: sql
      .uuid("episode_id")
      .$type<Uuid>()
      .references(() => episodeTable.id, { onDelete: "set null" }),
    error: sql.text("error"),
    createdAt: sql
      .timestamp("created_at", { mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: sql
      .timestamp("updated_at", { mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    sql
      .uniqueIndex("snatch_assignments_job_file_idx")
      .on(table.jobId, table.fileIndex),
    sql
      .uniqueIndex("snatch_assignments_job_destination_idx")
      .on(table.jobId, table.seasonId, table.episodeNumber),
  ],
);

export type DbSnatchJobAssignment =
  typeof snatchJobAssignmentTable.$inferSelect;
