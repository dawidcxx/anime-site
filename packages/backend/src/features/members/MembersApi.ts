import {
  EpisodeParams,
  HttpStatusCodes,
  membersContract,
  ProfileParams,
  type ProfileResponse,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { Hono } from "hono";
import * as v from "valibot";
import {
  getSignedInMember,
  requireMember,
} from "@/features/auth/AuthMiddleware";
import { isUploader } from "@/features/auth/RequireUploader";
import { Config } from "@/shared/Config";
import { MembersService } from "./MembersService";

@injectable()
export class MembersApi {
  constructor(
    private readonly membersService: MembersService = inject(MembersService),
    private readonly config: Config = inject(Config),
  ) {}

  build() {
    const router = new Hono();

    router.get(membersContract.me.path, (c) => {
      const member = c.get("member");
      if (!member) return c.json(null, HttpStatusCodes.OK);
      return c.json(
        {
          member,
          isUploader: isUploader(c.get("oidcIdentity"), this.config),
        },
        HttpStatusCodes.OK,
      );
    });

    router.get(membersContract.getProfile.path, requireMember, async (c) => {
      const params = v.parse(ProfileParams, c.req.param());
      const [member, recentAnime] = await Promise.all([
        this.membersService.getProfile(params.memberId),
        this.membersService.getRecentWatches(params.memberId),
      ]);
      const response: ProfileResponse = { member, recentAnime };
      return c.json(response, HttpStatusCodes.OK);
    });

    router.post(membersContract.recordWatch.path, async (c) => {
      const params = v.parse(EpisodeParams, c.req.param());
      const activity = await this.membersService.recordWatch(
        getSignedInMember(c).id,
        params.episodeId,
      );
      return c.json(activity, HttpStatusCodes.OK);
    });

    return router;
  }
}
