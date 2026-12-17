import type { SnatchJobStatus, SnatchTarget } from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";

export const snatchJobTable = sql.pgTable("snatch_jobs", {
  id: sql.uuid("id").defaultRandom().primaryKey(),
  releaseId: sql.integer("release_id").notNull(),
  releaseTitle: sql.text("release_title").notNull(),
  infoHash: sql.text("info_hash").notNull(),
  sizeBytes: sql.bigint("size_bytes", { mode: "number" }).notNull(),
  target: sql.jsonb("target").$type<SnatchTarget>().notNull(),
  status: sql.text("status").$type<SnatchJobStatus>().notNull(),
  downloadedBytes: sql
    .bigint("downloaded_bytes", { mode: "number" })
    .notNull()
    .default(0),
  error: sql.text("error"),
  claimToken: sql.uuid("claim_token"),
  // When claimed, this is the lease deadline; otherwise it is the next poll time.
  nextPollAt: sql
    .timestamp("next_poll_at", { mode: "date", withTimezone: true })
    .notNull()
    .defaultNow(),
  createdAt: sql
    .timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
  updatedAt: sql
    .timestamp("updated_at", { mode: "date" })
    .notNull()
    .defaultNow(),
});

export type DbSnatchJob = typeof snatchJobTable.$inferSelect;
