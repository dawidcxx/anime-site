import {
  InfoHash,
  SnatcherRelease,
  type SnatcherStatus,
  type SnatcherTorrent,
  SnatcherTorrentsResponse,
  type SnatcherTransfer,
  SnatcherTransferResponse,
  Uuid,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { boolean, object, parse } from "valibot";
import { Config } from "@/shared/Config";
import {
  inspectReleasePath,
  jobPath,
  PutSnatcherJobRequest,
  PutSnatcherJobResponse,
  SnatcherStatusResponse,
  statusPath,
  torrentPausePath,
  torrentResumePath,
  torrentsPath,
  torrentStopPath,
  transferPath,
} from "@/snatcher/protocol";
import {
  SnatcherBadRequestError,
  SnatcherConflictError,
  SnatcherDisabledError,
  SnatcherReleaseNotFoundError,
  SnatcherUnavailableError,
} from "./errors";

@injectable()
export class SnatcherClient {
  constructor(private readonly config = inject(Config)) {}

  async status(): Promise<SnatcherStatus> {
    const base = this.config.snatcherUrl;
    if (!base) return { state: "disabled" };
    try {
      const response = await fetch(new URL(statusPath, base), {
        headers: this.authHeaders(),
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

  async inspectRelease(releaseId: number): Promise<SnatcherRelease> {
    return this.request(inspectReleasePath, {
      method: "POST",
      body: { releaseId },
      timeoutMs: 30_000,
      parse: (value) => parse(SnatcherRelease, value),
    });
  }

  async putJob(
    jobId: Uuid,
    input: { releaseId: number; infoHash: string },
  ): Promise<{ jobId: Uuid; infoHash: string }> {
    const body = parse(PutSnatcherJobRequest, input);
    const result = await this.request(interpolate(jobPath, { jobId }), {
      method: "PUT",
      body,
      timeoutMs: 30_000,
      parse: (value) => parse(PutSnatcherJobResponse, value),
    });
    return result;
  }

  async getTransfer(infoHash: string): Promise<SnatcherTransfer> {
    const normalized = parse(InfoHash, infoHash);
    return this.request(
      interpolate(transferPath, { infoHash: normalized }),
      {
        method: "GET",
        timeoutMs: 15_000,
        parse: (value) => parse(SnatcherTransferResponse, value),
      },
    );
  }

  async listTorrents(): Promise<SnatcherTorrent[]> {
    const result = await this.request(torrentsPath, {
      method: "GET",
      timeoutMs: 15_000,
      parse: (value) => parse(SnatcherTorrentsResponse, value),
    });
    return result.torrents;
  }

  async pauseTorrent(infoHash: string): Promise<void> {
    await this.torrentAction(torrentPausePath, infoHash);
  }

  async resumeTorrent(infoHash: string): Promise<void> {
    await this.torrentAction(torrentResumePath, infoHash);
  }

  async stopTorrent(infoHash: string): Promise<void> {
    await this.torrentAction(torrentStopPath, infoHash);
  }

  private async torrentAction(
    pathTemplate: string,
    infoHash: string,
  ): Promise<void> {
    const normalized = parse(InfoHash, infoHash);
    await this.request(interpolate(pathTemplate, { infoHash: normalized }), {
      method: "POST",
      timeoutMs: 15_000,
      parse: (value) => parse(OkResponseSchema, value),
    });
  }

  private async request<T>(
    path: string,
    options: {
      method: string;
      body?: unknown;
      timeoutMs: number;
      parse: (value: unknown) => T;
    },
  ): Promise<T> {
    const base = this.config.snatcherUrl;
    if (!base) throw new SnatcherDisabledError();
    let response: Response;
    try {
      response = await fetch(new URL(path, base), {
        method: options.method,
        headers: {
          ...this.authHeaders(),
          ...(options.body === undefined
            ? {}
            : { "content-type": "application/json" }),
        },
        ...(options.body === undefined
          ? {}
          : { body: JSON.stringify(options.body) }),
        signal: AbortSignal.timeout(options.timeoutMs),
        redirect: "error",
      });
    } catch {
      throw new SnatcherUnavailableError();
    }
    if (!response.ok) {
      const message = await readErrorMessage(response);
      if (response.status === 400 || response.status === 422) {
        throw new SnatcherBadRequestError(message);
      }
      if (response.status === 404) {
        throw new SnatcherReleaseNotFoundError(message);
      }
      if (response.status === 409) {
        throw new SnatcherConflictError(message);
      }
      throw new SnatcherUnavailableError(message);
    }
    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new SnatcherUnavailableError();
    }
    try {
      return options.parse(json);
    } catch {
      throw new SnatcherUnavailableError(
        "The Snatcher service returned an invalid response",
      );
    }
  }

  private authHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${this.config.snatcherToken}` };
  }
}

function interpolate(
  template: string,
  params: Record<string, string>,
): string {
  return template.replace(/:([A-Za-z0-9_]+)/g, (_, key: string) => {
    const value = params[key];
    if (value === undefined) throw new Error(`Missing parameter '${key}'`);
    return encodeURIComponent(value);
  });
}

async function readErrorMessage(response: Response): Promise<string> {
  const fallback = `The Snatcher service returned ${response.status}`;
  try {
    const text = await response.text();
    try {
      const parsed = JSON.parse(text) as { message?: unknown };
      if (typeof parsed.message === "string" && parsed.message.length > 0) {
        return parsed.message;
      }
    } catch {
      // Use raw text when the body is not JSON.
    }
    return text.trim() || fallback;
  } catch {
    return fallback;
  }
}

const OkResponseSchema = object({ ok: boolean() });
