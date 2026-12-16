import { HttpStatusCodes, Uuid } from "@anime-site/common";
import { HttpError } from "@/lib/HttpErrorMetadata";

@HttpError({ status: HttpStatusCodes.BAD_REQUEST })
export class InvalidCommentParentError extends Error {
  constructor(public readonly params: { parentCommentId: Uuid }) {
    super("Reply target must be a top-level comment on the same episode");
  }
}