import { HttpStatusCodes, Uuid } from "@anime-site/common";
import { HttpError } from "@/lib/HttpErrorMetadata";

@HttpError({ status: HttpStatusCodes.NOT_FOUND })
export class MemberNotFoundError extends Error {
  constructor(public readonly params: { id: Uuid }) {
    super(`Member with id '${params.id}' not found`);
  }
}