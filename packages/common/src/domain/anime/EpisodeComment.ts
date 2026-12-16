import {
  InferOutput,
  maxLength,
  minLength,
  nullable,
  object,
  pipe,
  string,
} from "valibot";
import { JsDate } from "../core/JsDate";
import { Uuid } from "../core/Uuid";
import { MemberSummary } from "./MemberProfile";

export const EpisodeComment = object({
  id: Uuid,
  episodeId: Uuid,
  author: MemberSummary,
  body: pipe(string(), minLength(1), maxLength(4000)),
  createdAt: JsDate,
  parentCommentId: nullable(Uuid),
});

export type EpisodeComment = InferOutput<typeof EpisodeComment>;