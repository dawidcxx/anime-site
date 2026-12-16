import { Uuid } from "@anime-site/common";
import * as sql from "drizzle-orm/pg-core";

export const memberProfileTable = sql.pgTable(
  "member_profiles",
  {
    id: sql.uuid("id").defaultRandom().primaryKey().$type<Uuid>(),
    issuer: sql.text("issuer").notNull(),
    subject: sql.text("subject").notNull(),
    displayName: sql.text("display_name").notNull(),
    createdAt: sql
      .timestamp("created_at", { mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    sql
      .uniqueIndex("member_profiles_identity_idx")
      .on(table.issuer, table.subject),
  ],
);

export type DbMemberProfile = typeof memberProfileTable.$inferSelect;