import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import {
  ChunkParams,
  HttpStatusCodes,
  StartUploadRequest,
  UploadParams,
  Uuid,
  uploadsContract,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { type Context, Hono } from "hono";
import * as v from "valibot";
import { getSignedInMember } from "@/features/auth/AuthMiddleware";
import { isUploader, requireUploader } from "@/features/auth/RequireUploader";
import { Config } from "@/shared/Config";
import { MediaService } from "./MediaService";

const MediaParams = v.object({ mediaId: Uuid });

@injectable()
export class MediaApi {
  constructor(
    private readonly mediaService: MediaService = inject(MediaService),
    private readonly config: Config = inject(Config),
  ) {}

  build() {
    const router = new Hono();
    const uploaderOnly = requireUploader(this.config);

    router.post(uploadsContract.start.path, uploaderOnly, async (c) => {
      const request = v.parse(StartUploadRequest, await c.req.json());
      const started = await this.mediaService.createUploadSession(
        getSignedInMember(c).id,
        request,
      );
      return c.json(started, HttpStatusCodes.CREATED);
    });

    router.put(uploadsContract.chunk.path, uploaderOnly, async (c) => {
      const params = v.parse(ChunkParams, c.req.param());
      const contentLengthRaw = c.req.header("content-length");
      const contentLength =
        contentLengthRaw === undefined ? null : Number(contentLengthRaw);
      const receivedBytes = await this.mediaService.writeUploadChunk(
        params.uploadId,
        getSignedInMember(c).id,
        Number(params.index),
        c.req.raw.body,
        contentLength !== null && Number.isFinite(contentLength)
          ? contentLength
          : null,
      );
      return c.json({ receivedBytes }, HttpStatusCodes.OK);
    });

    router.post(uploadsContract.complete.path, uploaderOnly, async (c) => {
      const params = v.parse(UploadParams, c.req.param());
      const media = await this.mediaService.completeUpload(
        params.uploadId,
        getSignedInMember(c).id,
      );
      return c.json(
        { mediaId: media.id, url: media.url },
        HttpStatusCodes.CREATED,
      );
    });

    router.delete(uploadsContract.cancel.path, uploaderOnly, async (c) => {
      const params = v.parse(UploadParams, c.req.param());
      await this.mediaService.cancelUpload(
        params.uploadId,
        getSignedInMember(c).id,
      );
      return c.json({ ok: true }, HttpStatusCodes.OK);
    });

    const mediaHandler = (c: Context) =>
      serveMedia(
        c,
        this.mediaService,
        !isUploader(c.get("oidcIdentity"), this.config),
      );
    router.get("/media/:mediaId", mediaHandler);
    router.on("HEAD", "/media/:mediaId", mediaHandler);
    return router;
  }
}

async function serveMedia(
  c: Context,
  mediaService: MediaService,
  publishedOnly: boolean,
) {
  const params = v.parse(MediaParams, c.req.param());
  const { media, filePath } = await mediaService.resolveMedia(params.mediaId, {
    publishedOnly,
  });
  let size: number;
  try {
    size = (await stat(filePath)).size;
  } catch {
    return c.text("Not Found", HttpStatusCodes.NOT_FOUND);
  }

  const headers: Record<string, string> = {
    "Content-Type": media.contentType || "application/octet-stream",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "sandbox",
    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(media.originalName)}`,
  };

  const range = parseRange(c.req.header("range"), size);
  if (range === "invalid") {
    return new Response(null, {
      status: HttpStatusCodes.RANGE_NOT_SATISFIABLE,
      headers: {
        ...headers,
        "Content-Range": `bytes */${size}`,
      },
    });
  }

  const start = range?.start ?? 0;
  const end = range?.end ?? size - 1;
  const status = range ? HttpStatusCodes.PARTIAL_CONTENT : HttpStatusCodes.OK;
  headers["Content-Length"] = String(end - start + 1);
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;

  if (c.req.method === "HEAD") {
    return new Response(null, { status, headers });
  }

  const nodeStream = createReadStream(filePath, { start, end });
  const webStream = Readable.toWeb(nodeStream) as unknown as ReadableStream;
  return new Response(webStream, { status, headers });
}

function parseRange(
  header: string | undefined,
  size: number,
): { start: number; end: number } | "invalid" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return "invalid";
  const startRaw = match[1] ?? "";
  const endRaw = match[2] ?? "";
  if (startRaw === "" && endRaw === "") return "invalid";

  if (startRaw === "") {
    const suffix = Number(endRaw);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return "invalid";
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }

  const start = Number(startRaw);
  if (!Number.isSafeInteger(start) || start < 0 || start >= size) {
    return "invalid";
  }
  if (endRaw === "") return { start, end: size - 1 };
  const requestedEnd = Number(endRaw);
  if (!Number.isSafeInteger(requestedEnd) || requestedEnd < start) {
    return "invalid";
  }
  return { start, end: Math.min(requestedEnd, size - 1) };
}
