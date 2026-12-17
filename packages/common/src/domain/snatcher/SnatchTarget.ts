import {
  type InferOutput,
  integer,
  literal,
  minValue,
  number,
  object,
  pipe,
  variant,
} from "valibot";
import { Uuid } from "../core/Uuid";

const PositiveInt = pipe(number(), integer(), minValue(1));

export const SnatchTarget = variant("type", [
  object({
    type: literal("episode"),
    seasonId: Uuid,
    episodeNumber: PositiveInt,
  }),
  object({
    type: literal("series"),
    animeId: Uuid,
  }),
  object({
    type: literal("episodeRange"),
    seasonId: Uuid,
    from: PositiveInt,
    through: PositiveInt,
  }),
]);
export type SnatchTarget = InferOutput<typeof SnatchTarget>;
