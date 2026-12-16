import {
  array,
  check,
  InferOutput,
  maxLength,
  nullable,
  object,
  optional,
  pipe,
  string,
} from "valibot";
import { EpisodeComment } from "../domain/anime/EpisodeComment";
import { Uuid } from "../domain/core/Uuid";
import { EpisodeParams } from "./catalogContract";

export const EpisodeCommentsResponse = object({
  comments: array(EpisodeComment),
});

export type EpisodeCommentsResponse = InferOutput<
  typeof EpisodeCommentsResponse
>;

export const CreateEpisodeCommentRequest = object({
  body: pipe(
    string(),
    check((value) => value.trim().length > 0, "Must not be empty"),
    maxLength(4000),
  ),
  parentCommentId: optional(nullable(Uuid)),
});

export type CreateEpisodeCommentRequest = InferOutput<
  typeof CreateEpisodeCommentRequest
>;

export const commentsContract = {
  list: {
    method: "GET",
    path: "/episodes/:episodeId/comments",
    params: EpisodeParams,
    response: EpisodeCommentsResponse,
  },
  create: {
    method: "POST",
    path: "/episodes/:episodeId/comments",
    params: EpisodeParams,
    request: CreateEpisodeCommentRequest,
    response: EpisodeComment,
  },
} as const;