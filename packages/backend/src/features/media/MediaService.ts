import * as fs from "node:fs/promises";
import { resolve } from "node:path";
import {
  generateId,
  type MediaFile,
  type MediaKind,
  type StartUploadRequest,
  type Uuid,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { and, eq, exists, or, sql } from "drizzle-orm";
import { mediaUrl } from "@/features/catalog/CatalogService";
import { animeTable } from "@/features/catalog/model/animeTable";
import { episodeTable } from "@/features/catalog/model/episodeTable";
import { episodeVideoTable } from "@/features/catalog/model/episodeVideoTable";
import { seasonTable } from "@/features/catalog/model/seasonTable";
import { subtitleTrackTable } from "@/features/catalog/model/subtitleTrackTable";
import { Config } from "@/shared/Config";
import { DB, type DrizzleDb, type DrizzleTransaction } from "@/shared/Db";
import { OnInit } from "@/shared/OnInit";
import {
  MediaNotFoundError,
  UploadForbiddenError,
  UploadInvalidError,
  UploadNotFoundError,
  UploadTooLargeError,
} from "./error/mediaErrors";
import { type DbMediaFile, mediaFileTable } from "./model/mediaFileTable";
import {
  type DbUploadSession,
  uploadSessionTable,
} from "./model/uploadSessionTable";

export const UPLOAD_CHUNK_SIZE = 2 * 1024 * 1024;
const COVER_MAX_BYTES = 20 * 1024 * 1024;
const SUBTITLE_MAX_BYTES = 5 * 1024 * 1024;

export type ResolvedMedia = {
  media: MediaFile;
  filePath: string;
};

@injectable()
export class MediaService implements OnInit {
  private readonly uploadsDir: string;
  private readonly filesDir: string;

  constructor(
    private readonly db: DrizzleDb = inject(DB),
    private readonly config: Config = inject(Config),
  ) {
    this.uploadsDir = resolve(this.config.mediaRoot, "uploads");
    this.filesDir = resolve(this.config.mediaRoot, "files");
  }

  async init(): Promise<void> {
    await fs.mkdir(this.uploadsDir, { recursive: true });
    await fs.mkdir(this.filesDir, { recursive: true });
  }

  async createUploadSession(
    ownerMemberId: Uuid,
    input: StartUploadRequest,
  ): Promise<{ uploadId: Uuid; chunkSize: number }> {
    this.validateUploadKind(input.kind, input.filename, input.contentType);
    const maxBytes = this.maxBytesForKind(input.kind);
    if (input.sizeBytes > maxBytes) {
      throw new UploadTooLargeError(
        `The selected ${input.kind} file is larger than the allowed limit`,
      );
    }
    const uploadId = generateId();
    await this.db.insert(uploadSessionTable).values({
      id: uploadId,
      ownerMemberId,
      kind: input.kind,
      originalName: input.filename,
      contentType: input.contentType,
      totalSizeBytes: input.sizeBytes,
    });
    return { uploadId, chunkSize: UPLOAD_CHUNK_SIZE };
  }

  async writeUploadChunk(
    uploadId: Uuid,
    ownerMemberId: Uuid,
    index: number,
    body: ReadableStream<Uint8Array> | null,
    contentLength: number | null,
  ): Promise<number> {
    const session = await this.getUploadSession(uploadId, ownerMemberId);
    if (!Number.isSafeInteger(index) || index < 0) {
      throw new UploadInvalidError("Invalid upload chunk index");
    }
    const offset = index * UPLOAD_CHUNK_SIZE;
    if (offset >= session.totalSizeBytes) {
      throw new UploadInvalidError("Upload chunk index is out of range");
    }
    const maxChunkBytes = Math.min(
      UPLOAD_CHUNK_SIZE,
      session.totalSizeBytes - offset,
    );
    if (contentLength !== null && contentLength > maxChunkBytes) {
      throw new UploadTooLargeError("Upload chunk is too large");
    }
    if (!body) throw new UploadInvalidError("Upload chunk body is missing");

    await fs.mkdir(this.uploadsDir, { recursive: true });
    const tempPath = this.uploadTempPath(uploadId);
    const handle = await openOrCreate(tempPath);
    let written = 0;
    try {
      const reader = body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (written + value.byteLength > maxChunkBytes) {
          throw new UploadTooLargeError("Upload chunk is too large");
        }
        let chunkOffset = 0;
        while (chunkOffset < value.byteLength) {
          const result = await handle.write(
            value,
            chunkOffset,
            value.byteLength - chunkOffset,
            offset + written,
          );
          if (result.bytesWritten <= 0) {
            throw new Error("Failed to write upload chunk to disk");
          }
          chunkOffset += result.bytesWritten;
          written += result.bytesWritten;
        }
      }
    } finally {
      await handle.close();
    }
    if (written === 0) {
      throw new UploadInvalidError("Upload chunk body is empty");
    }
    return offset + written;
  }

  async completeUpload(
    uploadId: Uuid,
    ownerMemberId: Uuid,
  ): Promise<MediaFile> {
    const session = await this.getUploadSession(uploadId, ownerMemberId);
    const tempPath = this.uploadTempPath(uploadId);
    let sizeBytes: number;
    try {
      const info = await fs.stat(tempPath);
      sizeBytes = info.size;
    } catch {
      throw new UploadInvalidError("No file data was uploaded");
    }
    if (sizeBytes !== session.totalSizeBytes) {
      throw new UploadInvalidError(
        `Upload is incomplete: received ${sizeBytes} of ${session.totalSizeBytes} bytes`,
      );
    }

    const mediaId = generateId();
    const extension = extensionFor(
      session.kind,
      session.contentType,
      session.originalName,
    );
    const storageKey = `${mediaId}${extension}`;
    await fs.mkdir(this.filesDir, { recursive: true });
    const filePath = resolve(this.filesDir, storageKey);
    await fs.rename(tempPath, filePath);

    try {
      const [inserted] = await this.db
        .insert(mediaFileTable)
        .values({
          id: mediaId,
          kind: session.kind,
          storageKey,
          originalName: session.originalName,
          contentType: session.contentType,
          sizeBytes: session.totalSizeBytes,
        })
        .returning();
      if (!inserted) throw new Error("Failed to store media metadata");
      await this.db
        .delete(uploadSessionTable)
        .where(eq(uploadSessionTable.id, uploadId));
      return mapMedia(inserted);
    } catch (error) {
      await fs.rm(filePath, { force: true });
      throw error;
    }
  }

  async cancelUpload(uploadId: Uuid, ownerMemberId: Uuid): Promise<void> {
    await this.getUploadSession(uploadId, ownerMemberId);
    await fs.rm(this.uploadTempPath(uploadId), { force: true });
    await this.db
      .delete(uploadSessionTable)
      .where(eq(uploadSessionTable.id, uploadId));
  }

  async registerGeneratedFile(
    stagedPath: string,
    input: {
      kind: MediaKind;
      originalName: string;
      contentType: string;
      extension: string;
    },
    db: DrizzleDb | DrizzleTransaction = this.db,
    mediaId: Uuid = generateId(),
  ): Promise<MediaFile> {
    if (!/^\.[a-zA-Z0-9]{1,8}$/.test(input.extension)) {
      throw new UploadInvalidError("Invalid generated media extension");
    }
    let sizeBytes: number;
    try {
      const info = await fs.stat(stagedPath);
      if (!info.isFile() || info.size <= 0) {
        throw new UploadInvalidError("Generated media file is empty");
      }
      sizeBytes = info.size;
    } catch (error) {
      if (error instanceof UploadInvalidError) throw error;
      throw new UploadInvalidError("Generated media file is missing");
    }
    const storageKey = `${mediaId}${input.extension}`;
    await fs.mkdir(this.filesDir, { recursive: true });
    const filePath = resolve(this.filesDir, storageKey);
    await fs.rename(stagedPath, filePath);
    try {
      const [inserted] = await db
        .insert(mediaFileTable)
        .values({
          id: mediaId,
          kind: input.kind,
          storageKey,
          originalName: input.originalName,
          contentType: input.contentType,
          sizeBytes,
        })
        .returning();
      if (!inserted) throw new Error("Failed to store media metadata");
      return mapMedia(inserted);
    } catch (error) {
      await fs.rm(filePath, { force: true });
      throw error;
    }
  }

  get uploadStagingDir(): string {
    return this.uploadsDir;
  }

  async removeStoredVideoFile(storageKey: string): Promise<void> {
    await fs.rm(resolve(this.filesDir, storageKey), { force: true });
  }

  async resolveMedia(
    mediaId: Uuid,
    {
      db = this.db,
      publishedOnly = false,
    }: { db?: DrizzleDb | DrizzleTransaction; publishedOnly?: boolean } = {},
  ): Promise<ResolvedMedia> {
    const published = publishedOnly
      ? or(
          exists(
            db
              .select({ one: sql`1` })
              .from(animeTable)
              .where(eq(animeTable.bannerMediaId, mediaId)),
          ),
          exists(
            db
              .select({ one: sql`1` })
              .from(seasonTable)
              .where(eq(seasonTable.coverMediaId, mediaId)),
          ),
          exists(
            db
              .select({ one: sql`1` })
              .from(episodeTable)
              .where(eq(episodeTable.videoMediaId, mediaId)),
          ),
          exists(
            db
              .select({ one: sql`1` })
              .from(episodeVideoTable)
              .where(eq(episodeVideoTable.mediaFileId, mediaId)),
          ),
          exists(
            db
              .select({ one: sql`1` })
              .from(subtitleTrackTable)
              .where(eq(subtitleTrackTable.mediaId, mediaId)),
          ),
        )
      : undefined;
    const [row] = await db
      .select()
      .from(mediaFileTable)
      .where(and(eq(mediaFileTable.id, mediaId), published))
      .limit(1);
    if (!row) throw new MediaNotFoundError({ id: mediaId });
    return {
      media: mapMedia(row),
      filePath: resolve(this.filesDir, row.storageKey),
    };
  }

  private async getUploadSession(
    uploadId: Uuid,
    ownerMemberId: Uuid,
  ): Promise<DbUploadSession> {
    const [session] = await this.db
      .select()
      .from(uploadSessionTable)
      .where(eq(uploadSessionTable.id, uploadId))
      .limit(1);
    if (!session) throw new UploadNotFoundError({ id: uploadId });
    if (session.ownerMemberId !== ownerMemberId) {
      throw new UploadForbiddenError();
    }
    return session;
  }

  private uploadTempPath(uploadId: Uuid): string {
    return resolve(this.uploadsDir, `${uploadId}.part`);
  }

  private validateUploadKind(
    kind: MediaKind,
    filename: string,
    contentType: string,
  ) {
    const name = filename.toLowerCase();
    const type = contentType.toLowerCase();
    if (kind === "video") {
      if (!name.endsWith(".mp4") && !type.startsWith("video/mp4")) {
        throw new UploadInvalidError("Episode video must be an MP4 file");
      }
      return;
    }
    if (kind === "subtitle") {
      if (!name.endsWith(".vtt") && !type.startsWith("text/vtt")) {
        throw new UploadInvalidError("Subtitle track must be a WebVTT file");
      }
      return;
    }
    if (!type.startsWith("image/") && !/\.(png|jpe?g|webp|gif)$/.test(name)) {
      throw new UploadInvalidError("Season cover must be an image file");
    }
  }

  private maxBytesForKind(kind: MediaKind): number {
    if (kind === "video") return this.config.maxVideoUploadBytes;
    if (kind === "cover") return COVER_MAX_BYTES;
    return SUBTITLE_MAX_BYTES;
  }
}

async function openOrCreate(filePath: string) {
  try {
    return await fs.open(filePath, "r+");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    await fs.writeFile(filePath, new Uint8Array());
    return fs.open(filePath, "r+");
  }
}

function extensionFor(
  kind: MediaKind,
  contentType: string,
  filename: string,
): string {
  if (kind === "video") return ".mp4";
  if (kind === "subtitle") return ".vtt";
  const type = contentType.toLowerCase();
  if (type.includes("png")) return ".png";
  if (type.includes("jpeg") || type.includes("jpg")) return ".jpg";
  if (type.includes("webp")) return ".webp";
  if (type.includes("gif")) return ".gif";
  const match = /(\.[a-zA-Z0-9]{1,8})$/.exec(filename);
  return match?.[1]?.toLowerCase() ?? ".img";
}

function mapMedia(row: DbMediaFile): MediaFile {
  return {
    id: row.id,
    kind: row.kind,
    originalName: row.originalName,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    url: mediaUrl(row.id),
    createdAt: row.createdAt,
  };
}
