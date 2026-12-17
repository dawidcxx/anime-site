import { HttpStatusCodes } from "@anime-site/common";
import { HttpError } from "@/lib/HttpErrorMetadata";

@HttpError({ status: HttpStatusCodes.NOT_FOUND })
export class SnatcherReleaseNotFoundError extends Error {
  constructor(public readonly params: { releaseId: number }) {
    super(`Nyaa release ${params.releaseId} was not found`);
  }
}

@HttpError({ status: HttpStatusCodes.BAD_GATEWAY })
export class SnatcherReleaseFetchError extends Error {
  constructor(message: string) {
    super(message);
  }
}

@HttpError({ status: HttpStatusCodes.BAD_REQUEST })
export class SnatcherInvalidTorrentError extends Error {
  constructor(message: string) {
    super(message);
  }
}

@HttpError({ status: HttpStatusCodes.CONFLICT })
export class SnatcherJobConflictError extends Error {
  constructor(message: string) {
    super(message);
  }
}

@HttpError({ status: HttpStatusCodes.CONFLICT })
export class SnatcherTorrentStoppedError extends Error {
  constructor() {
    super("This torrent was stopped and cannot be resumed");
  }
}

@HttpError({ status: HttpStatusCodes.NOT_FOUND })
export class SnatcherTorrentNotFoundError extends Error {
  constructor(public readonly params: { infoHash: string }) {
    super(`Torrent '${params.infoHash}' was not found`);
  }
}

@HttpError({ status: HttpStatusCodes.SERVICE_UNAVAILABLE })
export class SnatcherEngineUnavailableError extends Error {
  constructor(message: string) {
    super(message);
  }
}
