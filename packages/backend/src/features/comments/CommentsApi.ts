import {
  CreateEpisodeCommentRequest,
  commentsContract,
  EpisodeParams,
  HttpStatusCodes,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { Hono } from "hono";
import * as v from "valibot";
import { getSignedInMember } from "@/features/auth/AuthMiddleware";
import { CommentsService } from "./CommentsService";

@injectable()
export class CommentsApi {
  constructor(
    private readonly commentsService: CommentsService = inject(CommentsService),
  ) {}

  build() {
    const router = new Hono();

    router.get(commentsContract.list.path, async (c) => {
      const params = v.parse(EpisodeParams, c.req.param());
      const comments = await this.commentsService.list(params.episodeId);
      return c.json({ comments }, HttpStatusCodes.OK);
    });

    router.post(commentsContract.create.path, async (c) => {
      const params = v.parse(EpisodeParams, c.req.param());
      const request = v.parse(CreateEpisodeCommentRequest, await c.req.json());
      const created = await this.commentsService.create(
        params.episodeId,
        getSignedInMember(c),
        request,
      );
      return c.json(created, HttpStatusCodes.CREATED);
    });

    return router;
  }
}
