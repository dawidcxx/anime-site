import {
  AnimeParams,
  catalogContract,
  CreateAnimeRequest,
  CreateEpisodeRequest,
  CreateSeasonRequest,
  CreateSubtitleTrackRequest,
  EpisodeParams,
  HttpStatusCodes,
  SeasonParams,
  SetSeasonCoverRequest,
  SetSkipRangesRequest,
  UpdateAnimeRequest,
  UpdateEpisodeRequest,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { Hono } from "hono";
import * as v from "valibot";
import { requireUploader } from "@/features/auth/RequireUploader";
import { Config } from "@/shared/Config";
import { CatalogService } from "./CatalogService";

@injectable()
export class CatalogApi {
  constructor(
    private readonly catalogService: CatalogService = inject(CatalogService),
    private readonly config: Config = inject(Config),
  ) {}

  build() {
    const router = new Hono();
    const uploaderOnly = requireUploader(this.config);

    router.get(catalogContract.list.path, async (c) => {
      const anime = await this.catalogService.getCatalog();
      return c.json({ anime }, HttpStatusCodes.OK);
    });

    router.get(catalogContract.getSeason.path, async (c) => {
      const params = v.parse(SeasonParams, c.req.param());
      const response = await this.catalogService.getSeason(params);
      return c.json(response, HttpStatusCodes.OK);
    });

    router.get(catalogContract.getEpisode.path, async (c) => {
      const params = v.parse(EpisodeParams, c.req.param());
      const response = await this.catalogService.getEpisode(params);
      return c.json(response, HttpStatusCodes.OK);
    });

    router.post(catalogContract.createAnime.path, uploaderOnly, async (c) => {
      const request = v.parse(CreateAnimeRequest, await c.req.json());
      const created = await this.catalogService.createAnime(request);
      return c.json(created, HttpStatusCodes.CREATED);
    });

    router.patch(catalogContract.updateAnime.path, uploaderOnly, async (c) => {
      const { animeId } = v.parse(AnimeParams, c.req.param());
      const request = v.parse(UpdateAnimeRequest, await c.req.json());
      const updated = await this.catalogService.updateAnime(animeId, request);
      return c.json(updated, HttpStatusCodes.OK);
    });

    router.post(catalogContract.createSeason.path, uploaderOnly, async (c) => {
      const request = v.parse(CreateSeasonRequest, await c.req.json());
      const created = await this.catalogService.createSeason(request);
      return c.json(created, HttpStatusCodes.CREATED);
    });

    router.put(catalogContract.setSeasonCover.path, uploaderOnly, async (c) => {
      const { seasonId } = v.parse(SeasonParams, c.req.param());
      const { coverMediaId } = v.parse(
        SetSeasonCoverRequest,
        await c.req.json(),
      );
      const season = await this.catalogService.setSeasonCover(
        seasonId,
        coverMediaId,
      );
      return c.json(season, HttpStatusCodes.OK);
    });

  router.post(catalogContract.createEpisode.path, uploaderOnly, async (c) => {
      const request = v.parse(CreateEpisodeRequest, await c.req.json());
      const created = await this.catalogService.createEpisode(request);
      return c.json(created, HttpStatusCodes.CREATED);
    });

    router.patch(catalogContract.updateEpisode.path, uploaderOnly, async (c) => {
      const { episodeId } = v.parse(EpisodeParams, c.req.param());
      const request = v.parse(UpdateEpisodeRequest, await c.req.json());
      const updated = await this.catalogService.updateEpisode(episodeId, request);
      return c.json(updated, HttpStatusCodes.OK);
    });

    router.post(
      catalogContract.addSubtitleTrack.path,
      uploaderOnly,
      async (c) => {
        const params = v.parse(EpisodeParams, c.req.param());
        const request = v.parse(CreateSubtitleTrackRequest, await c.req.json());
        const created = await this.catalogService.addSubtitleTrack(
          params.episodeId,
          request,
        );
        return c.json(created, HttpStatusCodes.CREATED);
      },
    );

    router.put(catalogContract.setSkipRanges.path, uploaderOnly, async (c) => {
      const params = v.parse(EpisodeParams, c.req.param());
      const request = v.parse(SetSkipRangesRequest, await c.req.json());
      const ranges = await this.catalogService.setSkipRanges(
        params.episodeId,
        request,
      );
      return c.json({ ranges }, HttpStatusCodes.OK);
    });

    return router;
  }
}
