import { type SkipRangeInput, skipRangeLabel } from "@anime-site/common";

export function parseSkipRange(
  kind: SkipRangeInput["kind"],
  startText: string,
  endText: string,
): SkipRangeInput | null {
  const startTrim = startText.trim();
  const endTrim = endText.trim();
  if (!startTrim && !endTrim) return null;
  if (!startTrim || !endTrim) {
    throw new Error(`${skipRangeLabel(kind)} needs both start and end times.`);
  }
  const startSeconds = Number(startTrim);
  const endSeconds = Number(endTrim);
  if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds)) {
    throw new Error(`${skipRangeLabel(kind)} times must be numbers.`);
  }
  return { kind, startSeconds, endSeconds };
}

export function readMediaDuration(file: File): Promise<number | undefined> {
  if (typeof document === "undefined") return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    let settled = false;
    const finish = (duration: number | undefined) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      resolve(duration);
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      finish(Number.isFinite(video.duration) ? video.duration : undefined);
    };
    video.onerror = () => finish(undefined);
    video.src = url;
  });
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const remaining = total % 60;
  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

export function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.length > 0) return error.message;
  return fallback;
}
