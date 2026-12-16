import { InferOutput, minLength, object, pipe, string } from "valibot";
import { JsDate } from "../core/JsDate";
import { Uuid } from "../core/Uuid";

export const MemberProfile = object({
  id: Uuid,
  displayName: pipe(string(), minLength(1)),
  createdAt: JsDate,
});

export type MemberProfile = InferOutput<typeof MemberProfile>;

export const MemberSummary = object({
  id: Uuid,
  displayName: pipe(string(), minLength(1)),
});

export type MemberSummary = InferOutput<typeof MemberSummary>;