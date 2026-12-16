import { check, pipe, string } from "valibot";

export const NonEmptyString = pipe(
  string(),
  check((value) => value.trim().length > 0, "Must not be empty"),
);