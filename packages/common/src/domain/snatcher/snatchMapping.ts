const RESOLUTION_OR_CODEC_NUMBERS = new Set([
  264, 265, 480, 576, 720, 1080, 1440, 2160, 360, 240,
]);

export function snatcherReleaseIdFromUrl(value: string): number | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    (url.hostname !== "nyaa.si" && url.hostname !== "www.nyaa.si")
  ) {
    return null;
  }
  const match = /^\/view\/(\d+)\/?$/.exec(url.pathname);
  if (!match?.[1]) return null;
  const id = Number(match[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function guessEpisodeNumber(filePath: string): number | null {
  const name = filePath.split("/").at(-1) ?? filePath;
  const stem = name.replace(/\.[a-zA-Z0-9]{1,8}$/, "");
  const patterns = [
    /\bS\d{1,2}E(\d{1,3})(?:v\d+)?\b/i,
    /(?:^|[\s._\-[(])(?:E|EP|Episode)[\s._-]?(\d{1,3})(?:v\d+)?(?=$|[\s._\])-])/i,
    /\s[-–]\s(\d{1,3})(?:v\d+)?(?=$|[\s._\-[(])/i,
    /\[(\d{1,3})(?:v\d+)?\]/,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(stem);
    if (!match?.[1]) continue;
    const value = Number(match[1]);
    if (!isPlausibleEpisode(value)) continue;
    return value;
  }
  return null;
}

function isPlausibleEpisode(value: number): boolean {
  if (!Number.isInteger(value) || value < 1 || value > 999) return false;
  if (RESOLUTION_OR_CODEC_NUMBERS.has(value)) return false;
  if (value >= 1900 && value <= 2099) return false;
  return true;
}
