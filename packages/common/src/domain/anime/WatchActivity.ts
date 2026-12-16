import { InferOutput, object } from "valibot";
import { JsDate } from "../core/JsDate";
import { Uuid } from "../core/Uuid";
import { Anime } from "./Anime";

export const WatchActivity = object({
  id: Uuid,
  memberId: Uuid,
  episodeId: Uuid,
  watchedAt: JsDate,
});

export type WatchActivity = InferOutput<typeof WatchActivity>;

export const RecentWatch = object({
  anime: Anime,
  latestEpisodeId: Uuid,
  lastWatchedAt: JsDate,
});

export type RecentWatch = InferOutput<typeof RecentWatch>;