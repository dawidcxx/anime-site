import { expect, test } from "bun:test";
import { SnatcherClient } from "@/features/snatcher/SnatcherClient";
import { Config } from "@/shared/Config";
import { SnatcherHttpServer } from "./SnatcherHttpServer";
import type { SnatcherService } from "./SnatcherService";

test("the snatcher accepts only authenticated internal requests", async () => {
  const snatcherToken = "x".repeat(32);
  const server = new SnatcherHttpServer(
    new Config({ httpHost: "127.0.0.1", httpPort: "0", snatcherToken }),
    {} as SnatcherService,
  );
  await server.init();
  try {
    const snatcherUrl = String(server.url);
    const client = new SnatcherClient(new Config({ snatcherUrl, snatcherToken }));
    expect(await client.status()).toEqual({ state: "connected" });
    const wrongToken = new SnatcherClient(
      new Config({ snatcherUrl, snatcherToken: "y".repeat(32) }),
    );
    expect(await wrongToken.status()).toEqual({ state: "unavailable" });
    const response = await fetch(new URL("/api/snatcher/status", snatcherUrl), {
      headers: { Authorization: `Bearer ${snatcherToken}` },
    });
    expect(response.status).toBe(404);
  } finally {
    await server.deinit();
  }
});

test("the app can run without a snatcher service", async () => {
  const client = new SnatcherClient(new Config({ snatcherUrl: "" }));
  expect(await client.status()).toEqual({ state: "disabled" });
});
