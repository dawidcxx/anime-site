import {
  AddEpisodeVideoRequest,
  AnimeParams,
  CatalogSearchQuery,
  CreateAnimeRequest,
  CreateEpisodeRequest,
  CreateSeasonRequest,
  CreateSubtitleTrackRequest,
  catalogContract,
  EncodeEpisodeVideoRequest,
  EpisodeParams,
  EpisodeVideoParams,
  HttpStatusCodes,
  RemoveEpisodeVideoRequest,
  SeasonParams,
  SetSeasonCoverRequest,
  SetSkipRangesRequest,
  UpdateAnimeRequest,
  UpdateEpisodeRequest,
  UpdateEpisodeVideoRequest,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { Hono } from "hono";
import * as v from "valibot";
import { requireUploader } from "@/features/auth/RequireUploader";
import { Config } from "@/shared/Config";
import { CatalogService } from "./CatalogService";
import { VideoEncodeService } from "./VideoEncodeService";

@injectable()
export class CatalogApi {
  constructor(
    private readonly catalogService: CatalogService = inject(CatalogService),
    private readonly config: Config = inject(Config),
    private readonly videoEncoder: VideoEncodeService = inject(
      VideoEncodeService,
    ),
  ) {}

  build() {
    const router = new Hono();
    const uploaderOnly = requireUploader(this.config);

    router.get(catalogContract.list.path, async (c) => {
      const anime = await this.catalogService.getCatalog();
      return c.json({ anime }, HttpStatusCodes.OK);
    });

    router.get(catalogContract.searchSeasons.path, async (c) => {
      const { q } = v.parse(CatalogSearchQuery, c.req.query());
      const results = await this.catalogService.searchSeasons(q);
      return c.json({ results }, HttpStatusCodes.OK);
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

    router.get(catalogContract.getAdminAnime.path, uploaderOnly, async (c) => {
      const { animeId } = v.parse(AnimeParams, c.req.param());
      const anime = await this.catalogService.getAdminAnime(animeId);
      return c.json(anime, HttpStatusCodes.OK);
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

    router.patch(
      catalogContract.updateEpisode.path,
      uploaderOnly,
      async (c) => {
        const { episodeId } = v.parse(EpisodeParams, c.req.param());
        const request = v.parse(UpdateEpisodeRequest, await c.req.json());
        const updated = await this.catalogService.updateEpisode(
          episodeId,
          request,
        );
        return c.json(updated, HttpStatusCodes.OK);
      },
    );

    router.get(
      catalogContract.listEpisodeVideos.path,
      uploaderOnly,
      async (c) => {
        const videos = await this.catalogService.listEpisodeVideos();
        return c.json({ videos }, HttpStatusCodes.OK);
      },
    );

    router.post(
      catalogContract.addEpisodeVideo.path,
      uploaderOnly,
      async (c) => {
        const { episodeId } = v.parse(EpisodeParams, c.req.param());
        const input = v.parse(AddEpisodeVideoRequest, await c.req.json());
        const video = await this.catalogService.addEpisodeVideo(
          episodeId,
          input,
        );
        return c.json(video, HttpStatusCodes.CREATED);
      },
    );

    router.patch(
      catalogContract.updateEpisodeVideo.path,
      uploaderOnly,
      async (c) => {
        const params = v.parse(EpisodeVideoParams, c.req.param());
        const input = v.parse(UpdateEpisodeVideoRequest, await c.req.json());
        const video = await this.catalogService.updateEpisodeVideo(
          params,
          input,
        );
        return c.json(video, HttpStatusCodes.OK);
      },
    );

    router.post(
      catalogContract.removeEpisodeVideo.path,
      uploaderOnly,
      async (c) => {
        const params = v.parse(EpisodeVideoParams, c.req.param());
        const input = v.parse(RemoveEpisodeVideoRequest, await c.req.json());
        const removed = await this.catalogService.removeEpisodeVideo(
          params,
          input,
        );
        return c.json({ removed }, HttpStatusCodes.OK);
      },
    );

    router.post(
      catalogContract.encodeEpisodeVideo.path,
      uploaderOnly,
      async (c) => {
        const params = v.parse(EpisodeVideoParams, c.req.param());
        const { preset } = v.parse(
          EncodeEpisodeVideoRequest,
          await c.req.json(),
        );
        const job = await this.videoEncoder.enqueue(params, preset);
        return c.json(job, HttpStatusCodes.OK);
      },
    );

    router.get(
      catalogContract.listEncodeVideoJobs.path,
      uploaderOnly,
      async (c) => {
        return c.json(
          { jobs: await this.videoEncoder.listJobs() },
          HttpStatusCodes.OK,
        );
      },
    );

    router.delete(
      catalogContract.cancelEncodeVideoJob.path,
      uploaderOnly,
      async (c) => {
        const { jobId } = v.parse(
          catalogContract.cancelEncodeVideoJob.params,
          c.req.param(),
        );
        await this.videoEncoder.cancelJob(jobId);
        return c.json({ removed: true }, HttpStatusCodes.OK);
      },
    );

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
