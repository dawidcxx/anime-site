import {
  generateId,
  MemberProfile,
  RecentWatch,
  Uuid,
  WatchActivity,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { and, desc, eq } from "drizzle-orm";
import type { OidcIdentity } from "@/features/auth/OidcIdentity";
import { mapAnime } from "@/features/catalog/CatalogService";
import { EpisodeNotFoundError } from "@/features/catalog/error/catalogErrors";
import { animeTable } from "@/features/catalog/model/animeTable";
import { episodeTable } from "@/features/catalog/model/episodeTable";
import { seasonTable } from "@/features/catalog/model/seasonTable";
import { DB, type DrizzleDb } from "@/shared/Db";
import { MemberNotFoundError } from "./error/membersErrors";
import {
  type DbMemberProfile,
  memberProfileTable,
} from "./model/memberProfileTable";
import {
  type DbWatchActivity,
  watchActivityTable,
} from "./model/watchActivityTable";

@injectable()
export class MembersService {
  constructor(private readonly db: DrizzleDb = inject(DB)) {}

  async ensureSystemMember(): Promise<MemberProfile> {
    return this.resolveMember({
      issuer: "anime-site:system",
      subject: "system",
      displayName: "System",
    });
  }

  async resolveMember(identity: OidcIdentity): Promise<MemberProfile> {
    const existing = await this.db
      .select()
      .from(memberProfileTable)
      .where(
        and(
          eq(memberProfileTable.issuer, identity.issuer),
          eq(memberProfileTable.subject, identity.subject),
        ),
      )
      .limit(1);
    if (existing[0]) return mapMember(existing[0]);

    const displayName = identity.displayName.trim() || "Member";
    const [inserted] = await this.db
      .insert(memberProfileTable)
      .values({
        id: generateId(),
        issuer: identity.issuer,
        subject: identity.subject,
        displayName,
      })
      .onConflictDoNothing()
      .returning();
    if (inserted) return mapMember(inserted);

    const raced = await this.db
      .select()
      .from(memberProfileTable)
      .where(
        and(
          eq(memberProfileTable.issuer, identity.issuer),
          eq(memberProfileTable.subject, identity.subject),
        ),
      )
      .limit(1);
    if (!raced[0]) throw new Error("Failed to resolve member profile");
    return mapMember(raced[0]);
  }

  async getProfile(id: Uuid): Promise<MemberProfile> {
    const [row] = await this.db
      .select()
      .from(memberProfileTable)
      .where(eq(memberProfileTable.id, id))
      .limit(1);
    if (!row) throw new MemberNotFoundError({ id });
    return mapMember(row);
  }

  async getRecentWatches(memberId: Uuid): Promise<RecentWatch[]> {
    const rows = await this.db
      .select({
        watchedAt: watchActivityTable.watchedAt,
        episodeId: episodeTable.id,
        anime: animeTable,
      })
      .from(watchActivityTable)
      .innerJoin(
        episodeTable,
        eq(watchActivityTable.episodeId, episodeTable.id),
      )
      .innerJoin(seasonTable, eq(episodeTable.seasonId, seasonTable.id))
      .innerJoin(animeTable, eq(seasonTable.animeId, animeTable.id))
      .where(eq(watchActivityTable.memberId, memberId))
      .orderBy(desc(watchActivityTable.watchedAt));

    const seenAnime = new Set<string>();
    const recent: RecentWatch[] = [];
    for (const row of rows) {
      if (seenAnime.has(row.anime.id)) continue;
      seenAnime.add(row.anime.id);
      recent.push({
        anime: mapAnime(row.anime),
        latestEpisodeId: row.episodeId,
        lastWatchedAt: row.watchedAt,
      });
    }
    return recent;
  }

  async recordWatch(memberId: Uuid, episodeId: Uuid): Promise<WatchActivity> {
    const [episode] = await this.db
      .select({ id: episodeTable.id })
      .from(episodeTable)
      .where(eq(episodeTable.id, episodeId))
      .limit(1);
    if (!episode) throw new EpisodeNotFoundError({ id: episodeId });

    const watchedAt = new Date();
    const [row] = await this.db
      .insert(watchActivityTable)
      .values({ id: generateId(), memberId, episodeId, watchedAt })
      .onConflictDoUpdate({
        target: [watchActivityTable.memberId, watchActivityTable.episodeId],
        set: { watchedAt },
      })
      .returning();
    if (!row) throw new Error("Failed to record watch activity");
    return mapWatchActivity(row);
  }
}

function mapMember(row: DbMemberProfile): MemberProfile {
  return {
    id: row.id,
    displayName: row.displayName,
    createdAt: row.createdAt,
  };
}

function mapWatchActivity(row: DbWatchActivity): WatchActivity {
  return {
    id: row.id,
    memberId: row.memberId,
    episodeId: row.episodeId,
    watchedAt: row.watchedAt,
  };
}
