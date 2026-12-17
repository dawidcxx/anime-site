import {
  CreateSnatchRequest,
  HttpStatusCodes,
  InspectSnatcherReleaseRequest,
  SnatchJobIdParams,
  SnatchTorrentParams,
  snatcherContract,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { Hono } from "hono";
import * as v from "valibot";
import { requireUploader } from "@/features/auth/RequireUploader";
import { Config } from "@/shared/Config";
import { SnatchJobService } from "./SnatchJobService";
import { SnatcherClient } from "./SnatcherClient";

@injectable()
export class SnatcherApi {
  constructor(
    private readonly client = inject(SnatcherClient),
    private readonly jobs = inject(SnatchJobService),
    private readonly config = inject(Config),
  ) {}

  build() {
    const router = new Hono();
    const uploaderOnly = requireUploader(this.config);

    router.get(
      snatcherContract.status.path,
      uploaderOnly,
      async (c) => c.json(await this.client.status()),
    );

    router.post(
      snatcherContract.inspectRelease.path,
      uploaderOnly,
      async (c) => {
        const request = v.parse(
          InspectSnatcherReleaseRequest,
          await c.req.json(),
        );
        const release = await this.jobs.inspectRelease(request.url);
        return c.json(release, HttpStatusCodes.OK);
      },
    );

    router.get(snatcherContract.listJobs.path, uploaderOnly, async (c) => {
      const jobs = await this.jobs.listJobs();
      return c.json({ jobs }, HttpStatusCodes.OK);
    });

    router.get(snatcherContract.getJob.path, uploaderOnly, async (c) => {
      const params = v.parse(SnatchJobIdParams, c.req.param());
      const job = await this.jobs.getJob(params.jobId);
      return c.json(job, HttpStatusCodes.OK);
    });

    router.post(snatcherContract.createJob.path, uploaderOnly, async (c) => {
      const request = v.parse(CreateSnatchRequest, await c.req.json());
      const job = await this.jobs.createJob(request);
      return c.json(job, HttpStatusCodes.CREATED);
    });

    router.post(snatcherContract.cancelJob.path, uploaderOnly, async (c) => {
      const params = v.parse(SnatchJobIdParams, c.req.param());
      const job = await this.jobs.cancelJob(params.jobId);
      return c.json(job, HttpStatusCodes.OK);
    });

    router.post(snatcherContract.retryJob.path, uploaderOnly, async (c) => {
      const params = v.parse(SnatchJobIdParams, c.req.param());
      const job = await this.jobs.retryJob(params.jobId);
      return c.json(job, HttpStatusCodes.OK);
    });

    router.get(snatcherContract.listTorrents.path, uploaderOnly, async (c) => {
      const torrents = await this.client.listTorrents();
      return c.json({ torrents }, HttpStatusCodes.OK);
    });

    router.post(
      snatcherContract.pauseTorrent.path,
      uploaderOnly,
      async (c) => {
        const params = v.parse(SnatchTorrentParams, c.req.param());
        await this.client.pauseTorrent(params.infoHash);
        return c.json({ ok: true }, HttpStatusCodes.OK);
      },
    );

    router.post(
      snatcherContract.resumeTorrent.path,
      uploaderOnly,
      async (c) => {
        const params = v.parse(SnatchTorrentParams, c.req.param());
        await this.client.resumeTorrent(params.infoHash);
        return c.json({ ok: true }, HttpStatusCodes.OK);
      },
    );

    router.post(
      snatcherContract.stopTorrent.path,
      uploaderOnly,
      async (c) => {
        const params = v.parse(SnatchTorrentParams, c.req.param());
        await this.client.stopTorrent(params.infoHash);
        return c.json({ ok: true }, HttpStatusCodes.OK);
      },
    );

    return router;
  }
}
