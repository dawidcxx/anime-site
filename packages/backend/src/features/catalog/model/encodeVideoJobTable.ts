import {
  type EncodeVideoJob,
  type EncodeVideoPreset,
  type Uuid,
} from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";
import { episodeTable } from "./episodeTable";
import { episodeVideoTable } from "./episodeVideoTable";

export const encodeVideoJobTable = sql.pgTable("encode_video_jobs", {
  id: sql.uuid("id").defaultRandom().primaryKey().$type<Uuid>(),
  episodeId: sql
    .uuid("episode_id")
    .notNull()
    .$type<Uuid>()
    .references(() => episodeTable.id, { onDelete: "cascade" }),
  inputVideoId: sql.uuid("input_video_id").notNull().$type<Uuid>(),
  outputVideoId: sql
    .uuid("output_video_id")
    .$type<Uuid>()
    .references(() => episodeVideoTable.id, { onDelete: "set null" }),
  preset: sql.text("preset").notNull().$type<EncodeVideoPreset>(),
  status: sql
    .text("status")
    .notNull()
    .default("queued")
    .$type<EncodeVideoJob["status"]>(),
  error: sql.text("error"),
  createdAt: sql
    .timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
});
