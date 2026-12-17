import { HttpStatusCodes } from "@anime-site/common";
import { HttpError } from "@/lib/HttpErrorMetadata";

@HttpError({ status: HttpStatusCodes.SERVICE_UNAVAILABLE })
export class SnatcherDisabledError extends Error {
  constructor() {
    super("The Snatcher service is not configured");
  }
}

@HttpError({ status: HttpStatusCodes.SERVICE_UNAVAILABLE })
export class SnatcherUnavailableError extends Error {
  constructor(message = "The Snatcher service is unavailable") {
    super(message);
  }
}

@HttpError({ status: HttpStatusCodes.NOT_FOUND })
export class SnatcherReleaseNotFoundError extends Error {
  constructor(message: string) {
    super(message);
  }
}

@HttpError({ status: HttpStatusCodes.BAD_REQUEST })
export class SnatcherBadRequestError extends Error {
  constructor(message: string) {
    super(message);
  }
}

@HttpError({ status: HttpStatusCodes.CONFLICT })
export class SnatcherConflictError extends Error {
  constructor(message: string) {
    super(message);
  }
}

@HttpError({ status: HttpStatusCodes.NOT_FOUND })
export class SnatchJobNotFoundError extends Error {
  constructor(public readonly params: { id: string }) {
    super(`Snatch job '${params.id}' not found`);
  }
}

@HttpError({ status: HttpStatusCodes.BAD_REQUEST })
export class InvalidSnatchRequestError extends Error {
  constructor(message: string) {
    super(message);
  }
}

@HttpError({ status: HttpStatusCodes.CONFLICT })
export class SnatchAssignmentConflictError extends Error {
  constructor(message: string) {
    super(message);
  }
}

@HttpError({ status: HttpStatusCodes.CONFLICT })
export class SnatchJobNotRetryableError extends Error {
  constructor(message: string) {
    super(message);
  }
}
