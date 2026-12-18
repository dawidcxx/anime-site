import type { Uuid } from "@anime-site/common";
import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { seasonTable } from "./seasonTable";

export const seasonSearchTable = pgTable("season_search", {
  seasonId: uuid("season_id")
    .primaryKey()
    .$type<Uuid>()
    .references(() => seasonTable.id, { onDelete: "cascade" }),
  searchText: text("search_text").notNull(),
});
