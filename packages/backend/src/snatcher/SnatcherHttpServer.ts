import { HttpStatusCodes } from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { Hono } from "hono";
import { bearerAuth } from "hono/bearer-auth";
import * as v from "valibot";
import { honoJsErrorHandler } from "@/lib/honoJsApiErrorHandler";
import { Logger } from "@/lib/Logger";
import { Config } from "@/shared/Config";
import type { OnDeinit } from "@/shared/OnDeinit";
import type { OnInit } from "@/shared/OnInit";
import {
  inspectReleasePath,
  InspectReleaseRequest,
  jobPath,
  PutSnatcherJobRequest,
  SnatcherJobParams,
  type SnatcherOkResponse,
  SnatcherStatusResponse,
  SnatcherTorrentParams,
  SnatcherTransferParams,
  statusPath,
  torrentPausePath,
  torrentResumePath,
  torrentsPath,
  torrentStopPath,
  transferPath,
} from "./protocol";
import { SnatcherService } from "./SnatcherService";

@injectable()
export class SnatcherHttpServer implements OnInit, OnDeinit {
  private server?: ReturnType<typeof Bun.serve>;

  constructor(
    private readonly config: Config = inject(Config),
    private readonly snatcher: SnatcherService = inject(SnatcherService),
  ) {}

  async init() {
    if (this.server) throw new Error("Snatcher already running");
    const token = this.config.snatcherToken;
    if (!token) {
      throw new Error("SNATCHER_TOKEN is required in snatcher mode");
    }
    const app = new Hono();
    app.onError((error, c) => {
      if (
        typeof (error as { getResponse?: unknown }).getResponse === "function"
      ) {
        return (error as { getResponse: () => Response }).getResponse();
      }
      if (error.constructor.name === "ValiError") {
        return c.json(
          { code: "ValidationError", message: error.message },
          HttpStatusCodes.BAD_REQUEST,
        );
      }
      return honoJsErrorHandler(Logger.for("snatcher.api"))(error, c);
    });
    app.use("*", bearerAuth({ token }));
    app.get(statusPath, (c) =>
      c.json({ service: "snatcher" } satisfies SnatcherStatusResponse),
    );
    app.post(inspectReleasePath, async (c) => {
      const request = v.parse(InspectReleaseRequest, await c.req.json());
      return c.json(await this.snatcher.inspectRelease(request.releaseId));
    });
    app.put(jobPath, async (c) => {
      const params = v.parse(SnatcherJobParams, c.req.param());
      const request = v.parse(PutSnatcherJobRequest, await c.req.json());
      const result = await this.snatcher.putJob(params.jobId, request);
      return c.json(result, HttpStatusCodes.CREATED);
    });
    app.get(transferPath, async (c) => {
      const params = v.parse(SnatcherTransferParams, c.req.param());
      return c.json(await this.snatcher.getTransfer(params.infoHash));
    });
    app.get(torrentsPath, async (c) => {
      return c.json({ torrents: await this.snatcher.listTorrents() });
    });
    app.post(torrentPausePath, async (c) => {
      const params = v.parse(SnatcherTorrentParams, c.req.param());
      await this.snatcher.pauseTorrent(params.infoHash);
      return c.json({ ok: true } satisfies SnatcherOkResponse);
    });
    app.post(torrentResumePath, async (c) => {
      const params = v.parse(SnatcherTorrentParams, c.req.param());
      await this.snatcher.resumeTorrent(params.infoHash);
      return c.json({ ok: true } satisfies SnatcherOkResponse);
    });
    app.post(torrentStopPath, async (c) => {
      const params = v.parse(SnatcherTorrentParams, c.req.param());
      await this.snatcher.stopTorrent(params.infoHash);
      return c.json({ ok: true } satisfies SnatcherOkResponse);
    });
    this.server = Bun.serve({
      hostname: this.config.httpHost,
      port: Number(this.config.httpPort),
      fetch: app.fetch,
    });
    Logger.for(SnatcherHttpServer).info(`Listening on ${this.server.url}`);
  }

  get url() {
    return this.server?.url;
  }

  async deinit() {
    await this.server?.stop();
    this.server = undefined;
  }
}
