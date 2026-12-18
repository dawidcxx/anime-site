import { array, boolean, InferOutput, nullable, object } from "valibot";
import { MemberProfile } from "../domain/anime/MemberProfile";
import { RecentWatch, WatchActivity } from "../domain/anime/WatchActivity";
import { Uuid } from "../domain/core/Uuid";
import { EpisodeParams } from "./catalogContract";

export const signInPath = "/api/auth/login";

export const MeResponse = nullable(
  object({
    member: MemberProfile,
    isUploader: boolean(),
  }),
);

export type MeResponse = InferOutput<typeof MeResponse>;

export const ProfileParams = object({
  memberId: Uuid,
});

export type ProfileParams = InferOutput<typeof ProfileParams>;

export const ProfileResponse = object({
  member: MemberProfile,
  recentAnime: array(RecentWatch),
});

export type ProfileResponse = InferOutput<typeof ProfileResponse>;

export const membersContract = {
  me: {
    method: "GET",
    path: "/me",
    response: MeResponse,
  },
  getProfile: {
    method: "GET",
    path: "/profiles/:memberId",
    params: ProfileParams,
    response: ProfileResponse,
  },
  recordWatch: {
    method: "POST",
    path: "/episodes/:episodeId/watch",
    params: EpisodeParams,
    response: WatchActivity,
  },
} as const;
