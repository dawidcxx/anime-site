import { InferOutput, minValue, number, object, picklist, pipe } from "valibot";
import { JsDate } from "../core/JsDate";
import { Uuid } from "../core/Uuid";

export const SkipRangeKind = picklist(["opening", "ending"]);
export type SkipRangeKind = InferOutput<typeof SkipRangeKind>;

export const SkipRange = object({
  id: Uuid,
  episodeId: Uuid,
  kind: SkipRangeKind,
  startSeconds: pipe(number(), minValue(0)),
  endSeconds: pipe(number(), minValue(0)),
  createdAt: JsDate,
});

export type SkipRange = InferOutput<typeof SkipRange>;

export type SkipRangeInput = {
  kind: SkipRangeKind;
  startSeconds: number;
  endSeconds: number;
};

export function validateSkipRanges(
  ranges: readonly SkipRangeInput[],
  durationSeconds?: number,
): string | null {
  const kinds = new Set<string>();
  for (const range of ranges) {
    if (kinds.has(range.kind)) {
      return `Only one ${range.kind} range is allowed per episode.`;
    }
    kinds.add(range.kind);
    if (
      !Number.isFinite(range.startSeconds) ||
      !Number.isFinite(range.endSeconds)
    ) {
      return "Skip range times must be finite numbers.";
    }
    if (range.startSeconds < 0) {
      return "Skip range start time must be zero or greater.";
    }
    if (range.endSeconds <= range.startSeconds) {
      return "Skip range end time must be greater than its start time.";
    }
    if (
      durationSeconds !== undefined &&
      Number.isFinite(durationSeconds) &&
      range.endSeconds > durationSeconds + 0.01
    ) {
      return "Skip range must end within the episode duration.";
    }
  }

  const ordered = [...ranges].sort((a, b) => a.startSeconds - b.startSeconds);
  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1]!;
    const current = ordered[index]!;
    if (previous.endSeconds > current.startSeconds) {
      return "Skip ranges must not overlap.";
    }
  }
  return null;
}

export function skipRangeLabel(kind: SkipRangeKind): string {
  return kind === "opening" ? "Opening" : "Ending";
}

export function emptySkipRange(kind: SkipRangeKind): SkipRangeInput & {
  kind: SkipRangeKind;
} {
  return { kind, startSeconds: 0, endSeconds: 0 };
}