import {
  type AddEpisodeVideoRequest,
  type AdminAnime,
  type AdminCatalogAnime,
  type AdminEpisodeVideo,
  Anime,
  type CatalogAnime,
  type CreateAnimeRequest,
  type CreateEpisodeRequest,
  type CreateSeasonRequest,
  type CreateSubtitleTrackRequest,
  Episode,
  type EpisodeDetailResponse,
  type EpisodeParams,
  type EpisodeVideo,
  type EpisodeVideoParams,
  type RemoveEpisodeVideoRequest,
  type Season,
  type SeasonDetailResponse,
  type SeasonParams,
  type SeasonSearchResult,
  type SetSkipRangesRequest,
  SkipRange,
  SubtitleTrack,
  type UpdateAnimeRequest,
  type UpdateEpisodeRequest,
  type UpdateEpisodeVideoRequest,
  Uuid,
  validateSkipRanges,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { mediaFileTable } from "@/features/media/model/mediaFileTable";
import { pendingVideoFileRemovalTable } from "@/features/media/model/pendingVideoFileRemovalTable";
import { isUniqueViolation } from "@/lib/postgresErrors";
import { DB, type DrizzleDb, type DrizzleTransaction } from "@/shared/Db";
import {
  AnimeNotFoundError,
  EpisodeNotFoundError,
  EpisodeNumberConflictError,
  EpisodeVideoConflictError,
  EpisodeVideoNotFoundError,
  InvalidMediaKindError,
  InvalidSkipRangeError,
  SeasonNotFoundError,
  SeasonNumberConflictError,
} from "./error/catalogErrors";
import { animeTable, type DbAnime } from "./model/animeTable";
import { encodeVideoJobTable } from "./model/encodeVideoJobTable";
import { type DbEpisode, episodeTable } from "./model/episodeTable";
import {
  type DbEpisodeVideo,
  episodeVideoTable,
} from "./model/episodeVideoTable";
import { seasonSearchTable } from "./model/seasonSearchTable";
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

  async getAdminAnime(animeId: Uuid): Promise<AdminCatalogAnime> {
    const [anime] = await this.db
      .select()
      .from(animeTable)
      .where(eq(animeTable.id, animeId));
    if (!anime) throw new AnimeNotFoundError({ id: animeId });

    const seasons = await this.db
      .select()
      .from(seasonTable)
      .where(eq(seasonTable.animeId, animeId))
      .orderBy(asc(seasonTable.seasonNumber));

    return { ...mapAdminAnime(anime), seasons: seasons.map(mapSeason) };
  }

  async searchSeasons(q: string): Promise<SeasonSearchResult[]> {
    const query = q.replace(/\s+/g, " ");
    if (!/[\p{L}\p{N}]/u.test(query) || query.includes("\0")) return [];

    const pattern = `%${query.replace(/[!%_]/g, "!$&")}%`;
    const text = seasonSearchTable.searchText;
    const exact = sql`${text} ILIKE ${pattern} ESCAPE '!'`;
    const rows = await this.db.transaction(async (tx) => {
      // Allow common typos in short titles without changing the pool-wide setting.
      await tx.execute(sql`SET LOCAL pg_trgm.word_similarity_threshold = 0.4`);
      return tx
        .select({
          seasonId: seasonTable.id,
          seasonNumber: seasonTable.seasonNumber,
          seasonTitle: seasonTable.displayTitle,
          animeTitle: animeTable.title,
          bannerMediaId: animeTable.bannerMediaId,
          coverMediaId: seasonTable.coverMediaId,
        })
        .from(seasonSearchTable)
        .innerJoin(seasonTable, eq(seasonTable.id, seasonSearchTable.seasonId))
        .innerJoin(animeTable, eq(animeTable.id, seasonTable.animeId))
        .where(sql`${exact} OR ${text} %> ${query}`)
        .orderBy(
          desc(
            sql`lower(${query}) IN (lower(${animeTable.title}), coalesce(lower(${animeTable.romajiTitle}), ''), coalesce(lower(${seasonTable.displayTitle}), ''))`,
          ),
          desc(exact),
          desc(sql`word_similarity(${query}, ${text})`),
          asc(animeTable.title),
          asc(seasonTable.seasonNumber),
          asc(seasonTable.id),
        )
        .limit(12);
    });
    return rows.map(({ bannerMediaId, coverMediaId, ...result }) => ({
      ...result,
      bannerImageUrl: bannerMediaId ? mediaUrl(bannerMediaId) : null,
      coverImageUrl: mediaUrl(coverMediaId),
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
    const videoRows = await this.episodeVideos(this.db, episodeId);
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
      videos: videoRows.map(({ video, sizeBytes }) =>
        mapEpisodeVideo(video, sizeBytes, animeRow.language),
      ),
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

  async updateAnime(
    animeId: Uuid,
    input: UpdateAnimeRequest,
  ): Promise<AdminAnime> {
    if (input.bannerMediaId) {
      await this.requireMediaKind(input.bannerMediaId, "cover");
    }

    const [updated] = await this.db
      .update(animeTable)
      .set({
        title: input.title?.trim(),
        romajiTitle:
          input.romajiTitle === undefined
            ? undefined
            : input.romajiTitle?.trim() || null,
        description: input.description?.trim() || null,
        language: input.language,
        bannerMediaId: input.bannerMediaId,
      })
      .where(eq(animeTable.id, animeId))
      .returning();
    if (!updated) throw new AnimeNotFoundError({ id: animeId });
    return mapAdminAnime(updated);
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
    return db.transaction((tx) => this.insertEpisode(input, tx));
  }

  private async insertEpisode(
    input: CreateEpisodeRequest,
    tx: DrizzleTransaction,
  ): Promise<Episode> {
    const [season] = await tx
      .select({ id: seasonTable.id })
      .from(seasonTable)
      .where(eq(seasonTable.id, input.seasonId))
      .limit(1);
    if (!season) throw new SeasonNotFoundError({ id: input.seasonId });

    await this.requireVideoMedia(tx, input.videoMediaId);

    try {
      const [inserted] = await tx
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
      await tx.insert(episodeVideoTable).values({
        episodeId: inserted.id,
        mediaFileId: input.videoMediaId,
        audioLanguage: input.audioLanguage,
        label: input.videoLabel?.trim() || null,
      });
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
    return this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(episodeTable)
        .set({
          title: input.title?.trim() || null,
          audioLanguage: input.audioLanguage,
        })
        .where(eq(episodeTable.id, episodeId))
        .returning();
      if (!updated) throw new EpisodeNotFoundError({ id: episodeId });
      if (updated.videoMediaId && input.audioLanguage !== undefined) {
        await tx
          .update(episodeVideoTable)
          .set({ audioLanguage: input.audioLanguage })
          .where(
            and(
              eq(episodeVideoTable.episodeId, episodeId),
              eq(episodeVideoTable.mediaFileId, updated.videoMediaId),
            ),
          );
      }
      return mapEpisode(updated);
    });
  }

  async listEpisodeVideos(): Promise<AdminEpisodeVideo[]> {
    const rows = await this.db
      .select({
        video: episodeVideoTable,
        episode: episodeTable,
        anime: animeTable,
        seasonNumber: seasonTable.seasonNumber,
        filename: mediaFileTable.originalName,
        sizeBytes: mediaFileTable.sizeBytes,
        job: encodeVideoJobTable,
      })
      .from(episodeVideoTable)
      .innerJoin(episodeTable, eq(episodeTable.id, episodeVideoTable.episodeId))
      .innerJoin(seasonTable, eq(seasonTable.id, episodeTable.seasonId))
      .innerJoin(animeTable, eq(animeTable.id, seasonTable.animeId))
      .innerJoin(
        mediaFileTable,
        eq(mediaFileTable.id, episodeVideoTable.mediaFileId),
      )
      .leftJoin(
        encodeVideoJobTable,
        and(
          eq(encodeVideoJobTable.inputVideoId, episodeVideoTable.id),
          eq(encodeVideoJobTable.preset, "720p"),
        ),
      )
      .orderBy(desc(episodeVideoTable.createdAt), asc(episodeVideoTable.id));
    return rows.map(
      ({ video, episode, anime, seasonNumber, filename, sizeBytes, job }) => ({
        ...mapEpisodeVideo(video, sizeBytes, anime.language),
        filename,
        episodeTitle: episode.title ?? `Episode ${episode.episodeNumber}`,
        animeTitle: anime.title,
        seasonNumber,
        episodeNumber: episode.episodeNumber,
        encodeJob: job && {
          id: job.id,
          inputVideoId: job.inputVideoId,
          preset: job.preset,
          status: job.status,
          outputVideoId: job.outputVideoId,
          error: job.error,
        },
      }),
    );
  }

  async addEpisodeVideo(
    episodeId: Uuid,
    input: AddEpisodeVideoRequest,
    db: DrizzleDb | DrizzleTransaction = this.db,
  ): Promise<EpisodeVideo> {
    return db.transaction(async (tx) => {
      const episode = await this.lockEpisode(tx, episodeId);
      const media = await this.requireVideoMedia(tx, input.mediaFileId);
      const [inserted] = await tx
        .insert(episodeVideoTable)
        .values({
          episodeId,
          mediaFileId: input.mediaFileId,
          audioLanguage: input.audioLanguage,
          label: input.label?.trim() || null,
        })
        .onConflictDoNothing()
        .returning();
      if (!inserted)
        throw new EpisodeVideoConflictError(
          "This file is already on the episode",
        );
      if (!episode.videoMediaId) {
        await tx
          .update(episodeTable)
          .set({ videoMediaId: media.id, audioLanguage: input.audioLanguage })
          .where(eq(episodeTable.id, episodeId));
      }
      return mapEpisodeVideo(inserted, media.sizeBytes, input.audioLanguage);
    });
  }

  async updateEpisodeVideo(
    params: EpisodeVideoParams,
    input: UpdateEpisodeVideoRequest,
  ): Promise<EpisodeVideo> {
    return this.db.transaction(async (tx) => {
      const episode = await this.lockEpisode(tx, params.episodeId);
      const video = await this.requireEpisodeVideo(tx, params);
      const media = await this.requireVideoMedia(tx, video.mediaFileId);
      const audioLanguage = input.audioLanguage ?? video.audioLanguage;
      const label =
        input.label === undefined ? video.label : input.label?.trim() || null;
      const [updated] = await tx
        .update(episodeVideoTable)
        .set({ audioLanguage, label })
        .where(eq(episodeVideoTable.id, video.id))
        .returning();
      if (!updated) throw new EpisodeVideoNotFoundError();

      if (
        input.audioLanguage !== undefined &&
        video.mediaFileId === episode.videoMediaId
      ) {
        await tx
          .update(episodeTable)
          .set({ audioLanguage: input.audioLanguage })
          .where(eq(episodeTable.id, episode.id));
      }
      return mapEpisodeVideo(updated, media.sizeBytes, episode.seriesLanguage);
    });
  }

  async removeEpisodeVideo(
    { episodeId, videoId }: EpisodeVideoParams,
    input: RemoveEpisodeVideoRequest,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const episode = await this.lockEpisode(tx, episodeId);
      const videos = await this.episodeVideos(tx, episodeId);
      const target = videos.find(({ video }) => video.id === videoId)?.video;
      if (!target) return false;
      const remaining = videos.filter(({ video }) => video.id !== videoId);
      const [active] = await tx
        .select({ id: encodeVideoJobTable.id })
        .from(encodeVideoJobTable)
        .where(
          and(
            eq(encodeVideoJobTable.inputVideoId, videoId),
            eq(encodeVideoJobTable.status, "queued"),
          ),
        )
        .limit(1);
      if (active)
        throw new EpisodeVideoConflictError(
          "Wait for the encode job to finish before removing this file",
        );

      const language = target.audioLanguage ?? episode.seriesLanguage;
      const sameLanguage = remaining.find(
        ({ video }) =>
          (video.audioLanguage ?? episode.seriesLanguage) === language,
      );
      if (!remaining.length && !input.confirmLastForEpisode) {
        throw new EpisodeVideoConflictError(
          "Confirm removal of the last video for this episode",
        );
      }
      if (!sameLanguage && !input.confirmLastForLanguage) {
        throw new EpisodeVideoConflictError(
          "Confirm removal of the last video in this language",
        );
      }

      // Serialize blob removal against other episodes attaching or culling the same file.
      const [media] = await tx
        .select()
        .from(mediaFileTable)
        .where(eq(mediaFileTable.id, target.mediaFileId))
        .for("update");
      if (episode.videoMediaId === target.mediaFileId) {
        const replacement = (sameLanguage ?? remaining[0])?.video;
        await tx
          .update(episodeTable)
          .set({
            videoMediaId: replacement?.mediaFileId ?? null,
            audioLanguage: replacement?.audioLanguage ?? null,
          })
          .where(eq(episodeTable.id, episodeId));
      }
      await tx
        .delete(episodeVideoTable)
        .where(eq(episodeVideoTable.id, videoId));
      const [inUse] = await tx
        .select({ id: episodeVideoTable.id })
        .from(episodeVideoTable)
        .where(eq(episodeVideoTable.mediaFileId, target.mediaFileId))
        .limit(1);
      if (media && !inUse) {
        await tx.delete(mediaFileTable).where(eq(mediaFileTable.id, media.id));
        await tx
          .insert(pendingVideoFileRemovalTable)
          .values({ storageKey: media.storageKey });
      }
      return true;
    });
  }

  async lockEpisode(tx: DrizzleTransaction, episodeId: Uuid) {
    const [episode] = await tx
      .select()
      .from(episodeTable)
      .where(eq(episodeTable.id, episodeId))
      .for("update");
    if (!episode) throw new EpisodeNotFoundError({ id: episodeId });
    const [series] = await tx
      .select({ language: animeTable.language })
      .from(seasonTable)
      .innerJoin(animeTable, eq(animeTable.id, seasonTable.animeId))
      .where(eq(seasonTable.id, episode.seasonId));
    if (!series) throw new SeasonNotFoundError({ id: episode.seasonId });
    return { ...episode, seriesLanguage: series.language };
  }

  async requireEpisodeVideo(
    db: DrizzleDb | DrizzleTransaction,
    { episodeId, videoId }: EpisodeVideoParams,
  ) {
    const [video] = await db
      .select()
      .from(episodeVideoTable)
      .where(
        and(
          eq(episodeVideoTable.episodeId, episodeId),
          eq(episodeVideoTable.id, videoId),
        ),
      );
    if (!video) throw new EpisodeVideoNotFoundError();
    return video;
  }

  private episodeVideos(db: DrizzleDb | DrizzleTransaction, episodeId: Uuid) {
    return db
      .select({ video: episodeVideoTable, sizeBytes: mediaFileTable.sizeBytes })
      .from(episodeVideoTable)
      .innerJoin(
        mediaFileTable,
        eq(mediaFileTable.id, episodeVideoTable.mediaFileId),
      )
      .where(eq(episodeVideoTable.episodeId, episodeId))
      .orderBy(desc(episodeVideoTable.createdAt), asc(episodeVideoTable.id));
  }

  private async requireVideoMedia(tx: DrizzleTransaction, mediaId: Uuid) {
    const [media] = await tx
      .select()
      .from(mediaFileTable)
      .where(eq(mediaFileTable.id, mediaId))
      .for("key share");
    if (media?.kind !== "video") {
      throw new InvalidMediaKindError({
        expected: "video",
        actual: media?.kind,
      });
    }
    return media;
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

function mapAdminAnime(row: DbAnime): AdminAnime {
  return { ...mapAnime(row), romajiTitle: row.romajiTitle };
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
    videoUrl: row.videoMediaId ? mediaUrl(row.videoMediaId) : null,
    createdAt: row.createdAt,
  };
}

function mapEpisodeVideo(
  row: DbEpisodeVideo,
  sizeBytes: number,
  seriesLanguage: Anime["language"],
): EpisodeVideo {
  return {
    ...row,
    audioLanguage: row.audioLanguage ?? seriesLanguage,
    sizeBytes,
    url: mediaUrl(row.mediaFileId),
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
