import {
  Anime,
  type CatalogAnime,
  type CreateAnimeRequest,
  type CreateEpisodeRequest,
  type CreateSeasonRequest,
  type CreateSubtitleTrackRequest,
  Episode,
  type EpisodeDetailResponse,
  type EpisodeParams,
  type Season,
  type SeasonDetailResponse,
  type SeasonParams,
  type SetSkipRangesRequest,
  SkipRange,
  SubtitleTrack,
  type UpdateAnimeRequest,
  type UpdateEpisodeRequest,
  Uuid,
  validateSkipRanges,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { asc, eq } from "drizzle-orm";
import { mediaFileTable } from "@/features/media/model/mediaFileTable";
import { isUniqueViolation } from "@/lib/postgresErrors";
import { DB, type DrizzleDb, type DrizzleTransaction } from "@/shared/Db";
import {
  AnimeNotFoundError,
  EpisodeNotFoundError,
  EpisodeNumberConflictError,
  InvalidMediaKindError,
  InvalidSkipRangeError,
  SeasonNotFoundError,
  SeasonNumberConflictError,
} from "./error/catalogErrors";
import { animeTable, type DbAnime } from "./model/animeTable";
import { type DbEpisode, episodeTable } from "./model/episodeTable";
import { type DbSeason, seasonTable } from "./model/seasonTable";
import { type DbSkipRange, skipRangeTable } from "./model/skipRangeTable";
import {
  type DbSubtitleTrack,
  subtitleTrackTable,
} from "./model/subtitleTrackTable";

@injectable()
export class CatalogService {
  constructor(private readonly db: DrizzleDb = inject(DB)) {}

  async getCatalog(): Promise<CatalogAnime[]> {
    const animeRows = await this.db
      .select()
      .from(animeTable)
      .orderBy(asc(animeTable.title));
    const seasonRows = await this.db
      .select()
      .from(seasonTable)
      .orderBy(asc(seasonTable.seasonNumber));
    const seasonsByAnime = new Map<string, Season[]>();
    for (const row of seasonRows) {
      const list = seasonsByAnime.get(row.animeId) ?? [];
      list.push(mapSeason(row));
      seasonsByAnime.set(row.animeId, list);
    }
    return animeRows.map((row) => ({
      ...mapAnime(row),
      seasons: seasonsByAnime.get(row.id) ?? [],
    }));
  }

  async getSeason({ seasonId }: SeasonParams): Promise<SeasonDetailResponse> {
    const [seasonRow] = await this.db
      .select()
      .from(seasonTable)
      .where(eq(seasonTable.id, seasonId))
      .limit(1);
    if (!seasonRow) throw new SeasonNotFoundError({ id: seasonId });
    const [animeRow] = await this.db
      .select()
      .from(animeTable)
      .where(eq(animeTable.id, seasonRow.animeId))
      .limit(1);
    if (!animeRow) throw new AnimeNotFoundError({ id: seasonRow.animeId });
    const episodeRows = await this.db
      .select()
      .from(episodeTable)
      .where(eq(episodeTable.seasonId, seasonId))
      .orderBy(asc(episodeTable.episodeNumber));
    return {
      season: mapSeason(seasonRow),
      anime: mapAnime(animeRow),
      episodes: episodeRows.map(mapEpisode),
    };
  }

  async getEpisode({
    episodeId,
  }: EpisodeParams): Promise<EpisodeDetailResponse> {
    const [episodeRow] = await this.db
      .select()
      .from(episodeTable)
      .where(eq(episodeTable.id, episodeId))
      .limit(1);
    if (!episodeRow) throw new EpisodeNotFoundError({ id: episodeId });
    const [seasonRow] = await this.db
      .select()
      .from(seasonTable)
      .where(eq(seasonTable.id, episodeRow.seasonId))
      .limit(1);
    if (!seasonRow) throw new SeasonNotFoundError({ id: episodeRow.seasonId });
    const [animeRow] = await this.db
      .select()
      .from(animeTable)
      .where(eq(animeTable.id, seasonRow.animeId))
      .limit(1);
    if (!animeRow) throw new AnimeNotFoundError({ id: seasonRow.animeId });
    const subtitleRows = await this.db
      .select()
      .from(subtitleTrackTable)
      .where(eq(subtitleTrackTable.episodeId, episodeId))
      .orderBy(asc(subtitleTrackTable.createdAt));
    const skipRows = await this.db
      .select()
      .from(skipRangeTable)
      .where(eq(skipRangeTable.episodeId, episodeId))
      .orderBy(asc(skipRangeTable.startSeconds));
    return {
      episode: mapEpisode(episodeRow),
      season: mapSeason(seasonRow),
      anime: mapAnime(animeRow),
      subtitles: subtitleRows.map(mapSubtitleTrack),
      skipRanges: skipRows.map(mapSkipRange),
    };
  }

  async createAnime(input: CreateAnimeRequest): Promise<Anime> {
    const title = input.title.trim();
    const [inserted] = await this.db
      .insert(animeTable)
      .values({ title, language: input.language })
      .returning();
    if (!inserted) throw new Error("Failed to create anime");
    return mapAnime(inserted);
  }

  async updateAnime(animeId: Uuid, input: UpdateAnimeRequest): Promise<Anime> {
    if (input.bannerMediaId) {
      await this.requireMediaKind(input.bannerMediaId, "cover");
    }

    const [updated] = await this.db
      .update(animeTable)
      .set({
        title: input.title?.trim(),
        description: input.description?.trim() || null,
        language: input.language,
        bannerMediaId: input.bannerMediaId,
      })
      .where(eq(animeTable.id, animeId))
      .returning();
    if (!updated) throw new AnimeNotFoundError({ id: animeId });
    return mapAnime(updated);
  }

  async createSeason(input: CreateSeasonRequest): Promise<Season> {
    const [anime] = await this.db
      .select({ id: animeTable.id })
      .from(animeTable)
      .where(eq(animeTable.id, input.animeId))
      .limit(1);
    if (!anime) throw new AnimeNotFoundError({ id: input.animeId });

    await this.requireMediaKind(input.coverMediaId, "cover");

    const description = input.description.trim();
    const displayTitle = input.displayTitle?.trim() || null;
    try {
      const [inserted] = await this.db
        .insert(seasonTable)
        .values({
          animeId: input.animeId,
          seasonNumber: input.seasonNumber,
          displayTitle,
          description,
          coverMediaId: input.coverMediaId,
        })
        .returning();
      if (!inserted) throw new Error("Failed to create season");
      return mapSeason(inserted);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new SeasonNumberConflictError({
          animeId: input.animeId,
          seasonNumber: input.seasonNumber,
        });
      }
      throw error;
    }
  }

  async setSeasonCover(seasonId: Uuid, coverMediaId: Uuid): Promise<Season> {
    await this.requireMediaKind(coverMediaId, "cover");
    const [updated] = await this.db
      .update(seasonTable)
      .set({ coverMediaId })
      .where(eq(seasonTable.id, seasonId))
      .returning();
    if (!updated) throw new SeasonNotFoundError({ id: seasonId });
    return mapSeason(updated);
  }

  async createEpisode(
    input: CreateEpisodeRequest,
    db: DrizzleDb | DrizzleTransaction = this.db,
  ): Promise<Episode> {
    const [season] = await db
      .select({ id: seasonTable.id })
      .from(seasonTable)
      .where(eq(seasonTable.id, input.seasonId))
      .limit(1);
    if (!season) throw new SeasonNotFoundError({ id: input.seasonId });

    await this.requireMediaKind(input.videoMediaId, "video", db);

    try {
      const [inserted] = await db
        .insert(episodeTable)
        .values({
          seasonId: input.seasonId,
          episodeNumber: input.episodeNumber,
          title: input.title?.trim() || null,
          audioLanguage: input.audioLanguage,
          videoMediaId: input.videoMediaId,
        })
        .returning();
      if (!inserted) throw new Error("Failed to create episode");
      return mapEpisode(inserted);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new EpisodeNumberConflictError({
          seasonId: input.seasonId,
          episodeNumber: input.episodeNumber,
        });
      }
      throw error;
    }
  }

  async updateEpisode(
    episodeId: Uuid,
    input: UpdateEpisodeRequest,
  ): Promise<Episode> {
    const [updated] = await this.db
      .update(episodeTable)
      .set({
        title: input.title?.trim() || null,
        audioLanguage: input.audioLanguage,
      })
      .where(eq(episodeTable.id, episodeId))
      .returning();
    if (!updated) throw new EpisodeNotFoundError({ id: episodeId });
    return mapEpisode(updated);
  }

  async addSubtitleTrack(
    episodeId: EpisodeParams["episodeId"],
    input: CreateSubtitleTrackRequest,
  ): Promise<SubtitleTrack> {
    await this.requireEpisode(episodeId);
    await this.requireMediaKind(input.mediaId, "subtitle");
    const [inserted] = await this.db
      .insert(subtitleTrackTable)
      .values({
        episodeId,
        languageTag: input.languageTag.trim(),
        label: input.label.trim(),
        mediaId: input.mediaId,
      })
      .returning();
    if (!inserted) throw new Error("Failed to add subtitle track");
    return mapSubtitleTrack(inserted);
  }

  async setSkipRanges(
    episodeId: EpisodeParams["episodeId"],
    input: SetSkipRangesRequest,
  ): Promise<SkipRange[]> {
    await this.requireEpisode(episodeId);
    const validationError = validateSkipRanges(
      input.ranges,
      input.durationSeconds,
    );
    if (validationError) throw new InvalidSkipRangeError(validationError);

    const rows = await this.db.transaction(async (tx) => {
      await tx
        .delete(skipRangeTable)
        .where(eq(skipRangeTable.episodeId, episodeId));
      if (input.ranges.length === 0) return [];
      return tx
        .insert(skipRangeTable)
        .values(
          input.ranges.map((range) => ({
            episodeId,
            kind: range.kind,
            startSeconds: range.startSeconds,
            endSeconds: range.endSeconds,
          })),
        )
        .returning();
    });
    return rows
      .map(mapSkipRange)
      .sort((left, right) => left.startSeconds - right.startSeconds);
  }

  private async requireEpisode(episodeId: Uuid) {
    const [episode] = await this.db
      .select({ id: episodeTable.id })
      .from(episodeTable)
      .where(eq(episodeTable.id, episodeId))
      .limit(1);
    if (!episode) throw new EpisodeNotFoundError({ id: episodeId });
  }

  private async requireMediaKind(
    mediaId: Uuid,
    expected: "video" | "cover" | "subtitle",
    db: DrizzleDb | DrizzleTransaction = this.db,
  ) {
    const [media] = await db
      .select({ id: mediaFileTable.id, kind: mediaFileTable.kind })
      .from(mediaFileTable)
      .where(eq(mediaFileTable.id, mediaId))
      .limit(1);
    if (!media) {
      throw new InvalidMediaKindError({ expected });
    }
    if (media.kind !== expected) {
      throw new InvalidMediaKindError({ expected, actual: media.kind });
    }
  }
}

export function mediaUrl(mediaId: Uuid): string {
  return `/api/media/${mediaId}`;
}

export function mapAnime(row: DbAnime): Anime {
  return {
    id: row.id,
    title: row.title,
    language: row.language,
    description: row.description,
    bannerImageUrl: row.bannerMediaId ? mediaUrl(row.bannerMediaId) : null,
    createdAt: row.createdAt,
  };
}

function mapSeason(row: DbSeason): Season {
  return {
    id: row.id,
    animeId: row.animeId,
    seasonNumber: row.seasonNumber,
    displayTitle: row.displayTitle,
    description: row.description,
    coverImageUrl: mediaUrl(row.coverMediaId),
    createdAt: row.createdAt,
  };
}

function mapEpisode(row: DbEpisode): Episode {
  return {
    id: row.id,
    seasonId: row.seasonId,
    episodeNumber: row.episodeNumber,
    title: row.title,
    audioLanguage: row.audioLanguage,
    videoUrl: mediaUrl(row.videoMediaId),
    createdAt: row.createdAt,
  };
}

function mapSubtitleTrack(row: DbSubtitleTrack): SubtitleTrack {
  return {
    id: row.id,
    episodeId: row.episodeId,
    languageTag: row.languageTag,
    label: row.label,
    url: mediaUrl(row.mediaId),
    createdAt: row.createdAt,
  };
}

function mapSkipRange(row: DbSkipRange): SkipRange {
  return {
    id: row.id,
    episodeId: row.episodeId,
    kind: row.kind,
    startSeconds: row.startSeconds,
    endSeconds: row.endSeconds,
    createdAt: row.createdAt,
  };
}
