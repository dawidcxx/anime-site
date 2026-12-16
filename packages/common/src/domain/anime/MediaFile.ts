import {
  InferOutput,
  integer,
  minLength,
  minValue,
  number,
  object,
  picklist,
  pipe,
  string,
} from "valibot";
import { JsDate } from "../core/JsDate";
import { Uuid } from "../core/Uuid";

export const MediaKind = picklist(["video", "cover", "subtitle"]);
export type MediaKind = InferOutput<typeof MediaKind>;

export const MediaFile = object({
  id: Uuid,
  kind: MediaKind,
  originalName: pipe(string(), minLength(1)),
  contentType: pipe(string(), minLength(1)),
  sizeBytes: pipe(number(), integer(), minValue(1)),
  url: pipe(string(), minLength(1)),
  createdAt: JsDate,
});

export type MediaFile = InferOutput<typeof MediaFile>;