import { type InferOutput, object } from "valibot";
import { Anime } from "./Anime";
import { Season } from "./Season";

export const SeasonSearchResult = object({
  seasonId: Season.entries.id,
  seasonNumber: Season.entries.seasonNumber,
  seasonTitle: Season.entries.displayTitle,
  animeTitle: Anime.entries.title,
  bannerImageUrl: Anime.entries.bannerImageUrl,
  coverImageUrl: Season.entries.coverImageUrl,
});

export type SeasonSearchResult = InferOutput<typeof SeasonSearchResult>;
