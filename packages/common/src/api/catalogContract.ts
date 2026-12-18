import {
  array,
  boolean,
  check,
  finite,
  InferOutput,
  integer,
  maxLength,
  minLength,
  minValue,
  nullable,
  number,
  object,
  optional,
  pipe,
  string,
  trim,
} from "valibot";
import { AdminAnime, Anime, AnimeLanguage } from "../domain/anime/Anime";
import { Episode } from "../domain/anime/Episode";
import {
  EncodeVideoJob,
  EncodeVideoPreset,
  EpisodeVideo,
} from "../domain/anime/EpisodeVideo";
import { Season } from "../domain/anime/Season";
import { SeasonSearchResult } from "../domain/anime/SeasonSearchResult";
import { SkipRange, SkipRangeKind } from "../domain/anime/SkipRange";
import { SubtitleTrack } from "../domain/anime/SubtitleTrack";
import { JsDate } from "../domain/core/JsDate";
import { Uuid } from "../domain/core/Uuid";
import { NonEmptyString } from "./schemas";

export const CatalogAnime = object({
  ...Anime.entries,
  title: NonEmptyString,
  seasons: array(Season),
});

export type CatalogAnime = InferOutput<typeof CatalogAnime>;

export const AdminCatalogAnime = object({
  ...CatalogAnime.entries,
  romajiTitle: AdminAnime.entries.romajiTitle,
});

export type AdminCatalogAnime = InferOutput<typeof AdminCatalogAnime>;

export const CatalogResponse = object({
  anime: array(CatalogAnime),
});

export type CatalogResponse = InferOutput<typeof CatalogResponse>;

export const CATALOG_SEARCH_MAX_LENGTH = 120;
export const CatalogSearchQuery = object({
  q: pipe(string(), trim(), minLength(2), maxLength(CATALOG_SEARCH_MAX_LENGTH)),
});

export const SeasonParams = object({
  seasonId: Uuid,
});

export type SeasonParams = InferOutput<typeof SeasonParams>;

export const SeasonDetailResponse = object({
  season: Season,
  anime: Anime,
  episodes: array(Episode),
});

export type SeasonDetailResponse = InferOutput<typeof SeasonDetailResponse>;

export const EpisodeParams = object({
  episodeId: Uuid,
});

export type EpisodeParams = InferOutput<typeof EpisodeParams>;

export const EpisodeDetailResponse = object({
  episode: Episode,
  season: Season,
  anime: Anime,
  videos: array(EpisodeVideo),
  subtitles: array(SubtitleTrack),
  skipRanges: array(SkipRange),
});

export type EpisodeDetailResponse = InferOutput<typeof EpisodeDetailResponse>;

export const CreateAnimeRequest = object({
  title: NonEmptyString,
  language: optional(AnimeLanguage),
});

export type CreateAnimeRequest = InferOutput<typeof CreateAnimeRequest>;

export const AnimeParams = object({
  animeId: Uuid,
});

export const UpdateAnimeRequest = object({
  title: optional(NonEmptyString),
  romajiTitle: optional(nullable(string())),
  description: Anime.entries.description,
  language: optional(AnimeLanguage),
  bannerMediaId: optional(nullable(Uuid)),
});

export type UpdateAnimeRequest = InferOutput<typeof UpdateAnimeRequest>;

export const CreateSeasonRequest = object({
  animeId: Uuid,
  seasonNumber: pipe(number(), integer(), minValue(1)),
  displayTitle: nullable(NonEmptyString),
  description: NonEmptyString,
  coverMediaId: Uuid,
});

export type CreateSeasonRequest = InferOutput<typeof CreateSeasonRequest>;

export const SetSeasonCoverRequest = object({
  coverMediaId: Uuid,
});

export const CreateEpisodeRequest = object({
  seasonId: Uuid,
  episodeNumber: pipe(number(), integer(), minValue(1)),
  title: nullable(NonEmptyString),
  videoMediaId: Uuid,
  audioLanguage: optional(Episode.entries.audioLanguage),
  videoLabel: optional(EpisodeVideo.entries.label),
});

export type CreateEpisodeRequest = InferOutput<typeof CreateEpisodeRequest>;

export const UpdateEpisodeRequest = object({
  title: Episode.entries.title,
  audioLanguage: optional(Episode.entries.audioLanguage),
});

export type UpdateEpisodeRequest = InferOutput<typeof UpdateEpisodeRequest>;

export const EpisodeVideoParams = object({
  ...EpisodeParams.entries,
  videoId: Uuid,
});
export type EpisodeVideoParams = InferOutput<typeof EpisodeVideoParams>;

export const AddEpisodeVideoRequest = object({
  mediaFileId: Uuid,
  audioLanguage: AnimeLanguage,
  label: EpisodeVideo.entries.label,
});
export type AddEpisodeVideoRequest = InferOutput<typeof AddEpisodeVideoRequest>;

export const UpdateEpisodeVideoRequest = object({
  audioLanguage: optional(EpisodeVideo.entries.audioLanguage),
  label: optional(EpisodeVideo.entries.label),
});
export type UpdateEpisodeVideoRequest = InferOutput<
  typeof UpdateEpisodeVideoRequest
>;

export const RemoveEpisodeVideoRequest = object({
  confirmLastForLanguage: boolean(),
  confirmLastForEpisode: boolean(),
});
export type RemoveEpisodeVideoRequest = InferOutput<
  typeof RemoveEpisodeVideoRequest
>;

export const EncodeEpisodeVideoRequest = object({
  preset: EncodeVideoPreset,
});

export const AdminEpisodeVideo = object({
  ...EpisodeVideo.entries,
  filename: NonEmptyString,
  episodeTitle: NonEmptyString,
  animeTitle: NonEmptyString,
  seasonNumber: Season.entries.seasonNumber,
  episodeNumber: Episode.entries.episodeNumber,
  encodeJob: nullable(EncodeVideoJob),
});
export type AdminEpisodeVideo = InferOutput<typeof AdminEpisodeVideo>;

export const AdminEncodeVideoJob = object({
  ...EncodeVideoJob.entries,
  episodeId: Uuid,
  episodeTitle: NonEmptyString,
  animeTitle: NonEmptyString,
  seasonNumber: Season.entries.seasonNumber,
  episodeNumber: Episode.entries.episodeNumber,
  inputFilename: nullable(NonEmptyString),
  createdAt: JsDate,
});
export type AdminEncodeVideoJob = InferOutput<typeof AdminEncodeVideoJob>;

export const CreateSubtitleTrackRequest = object({
  languageTag: NonEmptyString,
  label: NonEmptyString,
  mediaId: Uuid,
});

export type CreateSubtitleTrackRequest = InferOutput<
  typeof CreateSubtitleTrackRequest
>;

export const SkipRangeInputSchema = object({
  kind: SkipRangeKind,
  startSeconds: pipe(number(), finite(), minValue(0)),
  endSeconds: pipe(number(), finite(), minValue(0)),
});

export type SkipRangeInputSchema = InferOutput<typeof SkipRangeInputSchema>;

export const SetSkipRangesRequest = object({
  ranges: array(
    pipe(
      SkipRangeInputSchema,
      check(
        (range) => range.endSeconds > range.startSeconds,
        "End time must be greater than start time",
      ),
    ),
  ),
  durationSeconds: optional(pipe(number(), finite(), minValue(0))),
});

export type SetSkipRangesRequest = InferOutput<typeof SetSkipRangesRequest>;

export const SetSkipRangesResponse = object({
  ranges: array(SkipRange),
});

export type SetSkipRangesResponse = InferOutput<typeof SetSkipRangesResponse>;

export const catalogContract = {
  list: {
    method: "GET",
    path: "/catalog",
    response: CatalogResponse,
  },
  searchSeasons: {
    method: "GET",
    path: "/catalog/search",
    query: CatalogSearchQuery,
    response: object({ results: array(SeasonSearchResult) }),
  },
  getSeason: {
    method: "GET",
    path: "/seasons/:seasonId",
    params: SeasonParams,
    response: SeasonDetailResponse,
  },
  getEpisode: {
    method: "GET",
    path: "/episodes/:episodeId",
    params: EpisodeParams,
    response: EpisodeDetailResponse,
  },
  createAnime: {
    method: "POST",
    path: "/anime",
    request: CreateAnimeRequest,
    response: Anime,
  },
  getAdminAnime: {
    method: "GET",
    path: "/admin/anime/:animeId",
    params: AnimeParams,
    response: AdminCatalogAnime,
  },
  updateAnime: {
    method: "PATCH",
    path: "/anime/:animeId",
    params: AnimeParams,
    request: UpdateAnimeRequest,
    response: AdminAnime,
  },
  createSeason: {
    method: "POST",
    path: "/seasons",
    request: CreateSeasonRequest,
    response: Season,
  },
  setSeasonCover: {
    method: "PUT",
    path: "/seasons/:seasonId/cover",
    params: SeasonParams,
    request: SetSeasonCoverRequest,
    response: Season,
  },
  createEpisode: {
    method: "POST",
    path: "/episodes",
    request: CreateEpisodeRequest,
    response: Episode,
  },
  updateEpisode: {
    method: "PATCH",
    path: "/episodes/:episodeId",
    params: EpisodeParams,
    request: UpdateEpisodeRequest,
    response: Episode,
  },
  listEpisodeVideos: {
    method: "GET",
    path: "/admin/episode-videos",
    response: object({ videos: array(AdminEpisodeVideo) }),
  },
  addEpisodeVideo: {
    method: "POST",
    path: "/episodes/:episodeId/videos",
    params: EpisodeParams,
    request: AddEpisodeVideoRequest,
    response: EpisodeVideo,
  },
  updateEpisodeVideo: {
    method: "PATCH",
    path: "/episodes/:episodeId/videos/:videoId",
    params: EpisodeVideoParams,
    request: UpdateEpisodeVideoRequest,
    response: EpisodeVideo,
  },
  removeEpisodeVideo: {
    method: "POST",
    path: "/episodes/:episodeId/videos/:videoId/remove",
    params: EpisodeVideoParams,
    request: RemoveEpisodeVideoRequest,
    response: object({ removed: boolean() }),
  },
  encodeEpisodeVideo: {
    method: "POST",
    path: "/episodes/:episodeId/videos/:videoId/encode",
    params: EpisodeVideoParams,
    request: EncodeEpisodeVideoRequest,
    response: EncodeVideoJob,
  },
  listEncodeVideoJobs: {
    method: "GET",
    path: "/admin/encode-jobs",
    response: object({ jobs: array(AdminEncodeVideoJob) }),
  },
  cancelEncodeVideoJob: {
    method: "DELETE",
    path: "/admin/encode-jobs/:jobId",
    params: object({ jobId: Uuid }),
    response: object({ removed: boolean() }),
  },
  addSubtitleTrack: {
    method: "POST",
    path: "/episodes/:episodeId/subtitles",
    params: EpisodeParams,
    request: CreateSubtitleTrackRequest,
    response: SubtitleTrack,
  },
  setSkipRanges: {
    method: "PUT",
    path: "/episodes/:episodeId/skip-ranges",
    params: EpisodeParams,
    request: SetSkipRangesRequest,
    response: SetSkipRangesResponse,
  },
} as const;
