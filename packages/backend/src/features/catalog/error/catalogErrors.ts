import { HttpStatusCodes, Uuid } from "@anime-site/common";
import { HttpError } from "@/lib/HttpErrorMetadata";

@HttpError({ status: HttpStatusCodes.NOT_FOUND })
export class AnimeNotFoundError extends Error {
  constructor(public readonly params: { id: Uuid }) {
    super(`Anime with id '${params.id}' not found`);
  }
}

@HttpError({ status: HttpStatusCodes.NOT_FOUND })
export class SeasonNotFoundError extends Error {
  constructor(public readonly params: { id: Uuid }) {
    super(`Season with id '${params.id}' not found`);
  }
}

@HttpError({ status: HttpStatusCodes.NOT_FOUND })
export class EpisodeNotFoundError extends Error {
  constructor(public readonly params: { id: Uuid }) {
    super(`Episode with id '${params.id}' not found`);
  }
}

@HttpError({ status: HttpStatusCodes.NOT_FOUND })
export class EpisodeVideoNotFoundError extends Error {
  constructor() {
    super("Episode video not found");
  }
}

@HttpError({ status: HttpStatusCodes.CONFLICT })
export class EpisodeVideoConflictError extends Error {}

@HttpError({ status: HttpStatusCodes.CONFLICT })
export class EncodeVideoJobConflictError extends Error {}

@HttpError({ status: HttpStatusCodes.CONFLICT })
export class SeasonNumberConflictError extends Error {
  constructor(public readonly params: { animeId: Uuid; seasonNumber: number }) {
    super(
      `Season ${params.seasonNumber} already exists for anime '${params.animeId}'`,
    );
  }
}

@HttpError({ status: HttpStatusCodes.CONFLICT })
export class EpisodeNumberConflictError extends Error {
  constructor(
    public readonly params: { seasonId: Uuid; episodeNumber: number },
  ) {
    super(
      `Episode ${params.episodeNumber} already exists in season '${params.seasonId}'`,
    );
  }
}

@HttpError({ status: HttpStatusCodes.BAD_REQUEST })
export class InvalidMediaKindError extends Error {
  constructor(public readonly params: { expected: string; actual?: string }) {
    super(
      params.actual
        ? `Expected a ${params.expected} file, got a ${params.actual} file`
        : `Expected a ${params.expected} file`,
    );
  }
}

@HttpError({ status: HttpStatusCodes.BAD_REQUEST })
export class InvalidSkipRangeError extends Error {
  constructor(message: string) {
    super(message);
  }
}
