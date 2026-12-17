import type {
  CatalogAnime,
  SnatchJobStatus,
  SnatchTarget,
  SnatcherTorrentState,
} from "@anime-site/common";

export function snatchStatusLabel(status: SnatchJobStatus): string {
  switch (status) {
    case "queued":
      return "Queued";
    case "downloading":
      return "Downloading";
    case "processing":
      return "Processing";
    case "publishing":
      return "Publishing";
    case "published":
      return "Published";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
  }
}

export function snatchStatusVariant(
  status: SnatchJobStatus,
): "neutral" | "accent" | "success" | "warning" | "danger" {
  switch (status) {
    case "published":
      return "success";
    case "failed":
      return "danger";
    case "cancelled":
      return "neutral";
    case "queued":
      return "neutral";
    case "downloading":
    case "processing":
    case "publishing":
      return "accent";
  }
}

export function isActiveJob(status: SnatchJobStatus): boolean {
  return (
    status === "queued" ||
    status === "downloading" ||
    status === "processing" ||
    status === "publishing"
  );
}

export function torrentStateLabel(state: SnatcherTorrentState): string {
  switch (state) {
    case "checking":
      return "Checking";
    case "downloading":
      return "Downloading";
    case "seeding":
      return "Seeding";
    case "paused":
      return "Paused";
    case "stopped":
      return "Stopped";
    case "error":
      return "Error";
  }
}

export function torrentStateVariant(
  state: SnatcherTorrentState,
): "neutral" | "accent" | "success" | "warning" | "danger" {
  switch (state) {
    case "seeding":
      return "success";
    case "downloading":
      return "accent";
    case "checking":
      return "warning";
    case "error":
      return "danger";
    case "paused":
      return "warning";
    case "stopped":
      return "neutral";
  }
}

export function seasonDestinationLabel(
  seasonId: string,
  catalog: CatalogAnime[] | undefined,
): string {
  if (!catalog) return `Season ${seasonId.slice(0, 6)}`;
  for (const anime of catalog) {
    const season = anime.seasons.find((item) => item.id === seasonId);
    if (season) {
      return `${anime.title} · Season ${season.seasonNumber}`;
    }
  }
  return `Season ${seasonId.slice(0, 6)}`;
}

export function describeTarget(
  target: SnatchTarget,
  catalog: CatalogAnime[] | undefined,
): string {
  switch (target.type) {
    case "episode":
      return `${seasonDestinationLabel(target.seasonId, catalog)} · Episode ${target.episodeNumber}`;
    case "episodeRange":
      return `${seasonDestinationLabel(target.seasonId, catalog)} · Episodes ${target.from}–${target.through}`;
    case "series": {
      const anime = catalog?.find((item) => item.id === target.animeId);
      return anime ? `${anime.title} · Series` : "Anime series";
    }
  }
}
