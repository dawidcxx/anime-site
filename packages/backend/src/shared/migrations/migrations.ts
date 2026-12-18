import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const migration001 = readFileSync(
  resolve(__dirname, "./sql/001_initial_schema.sql"),
  "utf-8",
);
const migration002 = readFileSync(
  resolve(__dirname, "./sql/002_anime_library.sql"),
  "utf-8",
);
const migration003 = readFileSync(
  resolve(__dirname, "./sql/003_anime_snatcher.sql"),
  "utf-8",
);
const migration004 = readFileSync(
  resolve(__dirname, "./sql/004_snatch_job_claims.sql"),
  "utf-8",
);
const migration005 = readFileSync(
  resolve(__dirname, "./sql/005_anime_series_details.sql"),
  "utf-8",
);
const migration006 = readFileSync(
  resolve(__dirname, "./sql/006_anime_language.sql"),
  "utf-8",
);
const migration007 = readFileSync(
  resolve(__dirname, "./sql/007_episode_audio_language.sql"),
  "utf-8",
);
const migration008 = readFileSync(
  resolve(__dirname, "./sql/008_episode_videos.sql"),
  "utf-8",
);
const migration009 = readFileSync(
  resolve(__dirname, "./sql/009_season_search.sql"),
  "utf-8",
);
const migration010 = readFileSync(
  resolve(__dirname, "./sql/010_anime_romaji_title.sql"),
  "utf-8",
);

export const dbMigrations: readonly DbMigration[] = [
  migration("migration001", migration001),
  migration("migration002", migration002),
  migration("migration003", migration003),
  migration("migration004", migration004),
  migration("migration005", migration005),
  migration("migration006", migration006),
  migration("migration007", migration007),
  migration("migration008", migration008),
  migration("migration009", migration009),
  migration("migration010", migration010),
  // Add Migrations here
] as const;

export type DbMigration = {
  name: string;
  sql: string;
  checksum: string;
};

function migration(name: string, sql: string) {
  return {
    name: name,
    sql,
    checksum: createHash("sha256").update(sql).digest("hex"),
  } as const;
}
