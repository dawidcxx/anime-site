import { inject, injectable } from "@needle-di/core";
import { Hono } from "hono";
import { bearerAuth } from "hono/bearer-auth";
import { Logger } from "@/lib/Logger";
import { Config } from "@/shared/Config";
import type { OnDeinit } from "@/shared/OnDeinit";
import type { OnInit } from "@/shared/OnInit";
import { type SnatcherStatusResponse, statusPath } from "./protocol";

@injectable()
export class SnatcherHttpServer implements OnInit, OnDeinit {
  private server?: ReturnType<typeof Bun.serve>;

  constructor(private readonly config = inject(Config)) {}

  async init() {
    if (this.server) throw new Error("Snatcher already running");
    const app = new Hono();
    app.use("*", bearerAuth({ token: this.config.snatcherToken }));
    app.get(statusPath, (c) =>
      c.json({ service: "snatcher" } satisfies SnatcherStatusResponse),
    );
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