import type { SnatcherStatus } from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { parse } from "valibot";
import { Config } from "@/shared/Config";
import { SnatcherStatusResponse, statusPath } from "@/snatcher/protocol";

@injectable()
export class SnatcherClient {
  constructor(private readonly config = inject(Config)) {}

  async status(): Promise<SnatcherStatus> {
    const base = this.config.snatcherUrl;
    if (!base) return { state: "disabled" };
    try {
      const response = await fetch(new URL(statusPath, base), {
        headers: { Authorization: `Bearer ${this.config.snatcherToken}` },
        signal: AbortSignal.timeout(3000),
        redirect: "error",
      });
      if (!response.ok) {
        await response.body?.cancel();
        return { state: "unavailable" };
      }
      parse(SnatcherStatusResponse, await response.json());
      return { state: "connected" };
    } catch {
      return { state: "unavailable" };
    }
  }
}