import * as sql from "drizzle-orm/pg-core";

export const pendingVideoFileRemovalTable = sql.pgTable(
  "pending_video_file_removals",
  {
    storageKey: sql.text("storage_key").primaryKey(),
  },
);
