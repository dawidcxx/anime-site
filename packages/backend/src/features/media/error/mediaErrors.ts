import { HttpStatusCodes, Uuid } from "@anime-site/common";
import { HttpError } from "@/lib/HttpErrorMetadata";

@HttpError({ status: HttpStatusCodes.NOT_FOUND })
export class MediaNotFoundError extends Error {
  constructor(public readonly params: { id: Uuid }) {
    super(`Media with id '${params.id}' not found`);
  }
}

@HttpError({ status: HttpStatusCodes.NOT_FOUND })
export class UploadNotFoundError extends Error {
  constructor(public readonly params: { id: Uuid }) {
    super(`Upload session with id '${params.id}' not found`);
  }
}

@HttpError({ status: HttpStatusCodes.FORBIDDEN })
export class UploadForbiddenError extends Error {
  constructor() {
    super("This upload session belongs to another member");
  }
}

@HttpError({ status: HttpStatusCodes.BAD_REQUEST })
export class UploadInvalidError extends Error {
  constructor(message: string) {
    super(message);
  }
}

@HttpError({ status: HttpStatusCodes.PAYLOAD_TOO_LARGE })
export class UploadTooLargeError extends Error {
  constructor(message: string) {
    super(message);
  }
}