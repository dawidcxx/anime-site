import { snatcherContract } from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { Hono } from "hono";
import { requireUploader } from "@/features/auth/RequireUploader";
import { Config } from "@/shared/Config";
import { SnatcherClient } from "./SnatcherClient";

@injectable()
export class SnatcherApi {
  constructor(
    private readonly client = inject(SnatcherClient),
    private readonly config = inject(Config),
  ) {}

  build() {
    const router = new Hono();
    router.get(
      snatcherContract.status.path,
      requireUploader(this.config),
      async (c) => c.json(await this.client.status()),
    );
    return router;
  }
}