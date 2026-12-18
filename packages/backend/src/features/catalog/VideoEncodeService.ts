import * as fs from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import {
  type AdminEncodeVideoJob,
  type EncodeVideoJob,
  type EncodeVideoPreset,
  type EpisodeVideoParams,
  generateId,
  type Uuid,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { and, asc, desc, eq } from "drizzle-orm";
import { MediaService } from "@/features/media/MediaService";
import { mediaFileTable } from "@/features/media/model/mediaFileTable";
import { pendingVideoFileRemovalTable } from "@/features/media/model/pendingVideoFileRemovalTable";
import { Logger } from "@/lib/Logger";
import { Config } from "@/shared/Config";
import { DB, type DrizzleDb } from "@/shared/Db";
import type { OnDeinit } from "@/shared/OnDeinit";
import type { OnInit } from "@/shared/OnInit";
import { CatalogService } from "./CatalogService";
import { EncodeVideoJobConflictError } from "./error/catalogErrors";
import { animeTable } from "./model/animeTable";
import { encodeVideoJobTable } from "./model/encodeVideoJobTable";
import { episodeTable } from "./model/episodeTable";
import { episodeVideoTable } from "./model/episodeVideoTable";
import { seasonTable } from "./model/seasonTable";

@injectable()
export class VideoEncodeService implements OnInit, OnDeinit {
  private timer: ReturnType<typeof setInterval> | null = null;
  private currentTick: Promise<void> | null = null;
  private activeEncode: { id: Uuid; cancellation: AbortController } | null =
    null;
  private stopEncoding: (() => void) | null = null;
  private stopping = false;

  constructor(
    private readonly db: DrizzleDb = inject(DB),
    private readonly config: Config = inject(Config),
    private readonly catalog: CatalogService = inject(CatalogService),
    private readonly media: MediaService = inject(MediaService),
  ) {}

  async listJobs(): Promise<AdminEncodeVideoJob[]> {
    const rows = await this.db
      .select({
        job: encodeVideoJobTable,
        animeTitle: animeTable.title,
        episodeTitle: episodeTable.title,
        episodeNumber: episodeTable.episodeNumber,
        seasonNumber: seasonTable.seasonNumber,
        inputFilename: mediaFileTable.originalName,
      })
      .from(encodeVideoJobTable)
      .innerJoin(
        episodeTable,
        eq(episodeTable.id, encodeVideoJobTable.episodeId),
      )
      .innerJoin(seasonTable, eq(seasonTable.id, episodeTable.seasonId))
      .innerJoin(animeTable, eq(animeTable.id, seasonTable.animeId))
      .leftJoin(
        episodeVideoTable,
        eq(episodeVideoTable.id, encodeVideoJobTable.inputVideoId),
      )
      .leftJoin(
        mediaFileTable,
        eq(mediaFileTable.id, episodeVideoTable.mediaFileId),
      )
      .orderBy(
        desc(encodeVideoJobTable.createdAt),
        asc(encodeVideoJobTable.id),
      );
    return rows.map(({ job, episodeTitle, ...details }) => ({
      ...job,
      ...details,
      episodeTitle: episodeTitle ?? `Episode ${details.episodeNumber}`,
    }));
  }

  async enqueue(
    params: EpisodeVideoParams,
    preset: EncodeVideoPreset,
  ): Promise<EncodeVideoJob> {
    return this.db.transaction(async (tx) => {
      await this.catalog.lockEpisode(tx, params.episodeId);
      await this.catalog.requireEpisodeVideo(tx, params);
      const matchingJob = and(
        eq(encodeVideoJobTable.inputVideoId, params.videoId),
        eq(encodeVideoJobTable.preset, preset),
      );
      const [existing] = await tx
        .select()
        .from(encodeVideoJobTable)
        .where(matchingJob);
      if (existing?.status === "queued" || existing?.outputVideoId)
        return existing;
      if (existing) {
        const [retried] = await tx
          .update(encodeVideoJobTable)
          .set({
            // An old output might still be awaiting disk cleanup.
            id: existing.status === "completed" ? generateId() : existing.id,
            status: "queued",
            error: null,
            createdAt: new Date(),
          })
          .where(matchingJob)
          .returning();
        if (!retried) throw new Error("Could not retry the encode job");
        return retried;
      }
      const [queued] = await tx
        .insert(encodeVideoJobTable)
        .values({
          episodeId: params.episodeId,
          inputVideoId: params.videoId,
          preset,
        })
        .returning();
      if (!queued) throw new Error("Could not queue the encode job");
      return queued;
    });
  }

  async cancelJob(id: Uuid): Promise<void> {
    if (this.activeEncode?.id !== id) {
      const removed = await this.db.transaction(async (tx) => {
        const [waiting] = await tx
          .select({ id: encodeVideoJobTable.id })
          .from(encodeVideoJobTable)
          .where(
            and(
              eq(encodeVideoJobTable.id, id),
              eq(encodeVideoJobTable.status, "queued"),
            ),
          )
          .for("update", { skipLocked: true });
        if (!waiting) return false;
        await tx.delete(encodeVideoJobTable).where(eq(encodeVideoJobTable.id, id));
        return true;
      });
      if (removed) return;
    }

    const active = this.activeEncode;
    if (active?.id === id) {
      active.cancellation.abort();
      this.stopEncoding?.();
      await this.currentTick;
    }

    const [remaining] = await this.db
      .select({ status: encodeVideoJobTable.status })
      .from(encodeVideoJobTable)
      .where(eq(encodeVideoJobTable.id, id));
    if (!remaining) return;
    throw new EncodeVideoJobConflictError(
      remaining.status === "queued"
        ? "The encode could not be cancelled right now. Try again."
        : "This encode is no longer queued or encoding.",
    );
  }

  async init(): Promise<void> {
    this.stopping = false;
    this.timer = setInterval(() => void this.tick(), 3_000);
    this.timer.unref?.();
  }

  async deinit(): Promise<void> {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.stopEncoding?.();
    await this.currentTick;
  }

  tick(): Promise<void> {
    if (this.currentTick) return this.currentTick;
    this.currentTick = this.removeCulledFile()
      .catch((error: unknown) =>
        logger.warn("Could not remove a culled video file", { error }),
      )
      .then(() => this.processJob())
      .catch((error: unknown) => {
        if (!this.stopping)
          logger.warn("Could not process video encode job", { error });
      })
      .finally(() => {
        this.currentTick = null;
      });
    return this.currentTick;
  }

  private async removeCulledFile(): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [pending] = await tx
        .select()
        .from(pendingVideoFileRemovalTable)
        .orderBy(asc(pendingVideoFileRemovalTable.storageKey))
        .limit(1)
        .for("update", { skipLocked: true });
      if (!pending) return;
      await this.media.removeStoredVideoFile(pending.storageKey);
      await tx
        .delete(pendingVideoFileRemovalTable)
        .where(eq(pendingVideoFileRemovalTable.storageKey, pending.storageKey));
    });
  }

  private async processJob(): Promise<void> {
    if (this.stopping) return;
    // Keep the claim until the output is published. A worker exit releases the
    // row lock and leaves the job queued for the next worker.
    await this.db.transaction(async (tx) => {
      const [job] = await tx
        .select()
        .from(encodeVideoJobTable)
        .where(eq(encodeVideoJobTable.status, "queued"))
        .orderBy(
          asc(encodeVideoJobTable.createdAt),
          asc(encodeVideoJobTable.id),
        )
        .limit(1)
        .for("update", { skipLocked: true });
      if (!job) return;
      const stagedPath = resolve(
        this.media.uploadStagingDir,
        `${generateId()}.encode.mp4`,
      );
      const cancellation = new AbortController();
      this.activeEncode = { id: job.id, cancellation };
      try {
        const input = await this.catalog.requireEpisodeVideo(tx, {
          episodeId: job.episodeId,
          videoId: job.inputVideoId,
        });
        const source = await this.media.resolveMedia(input.mediaFileId, {
          db: tx,
        });
        await fs.mkdir(this.media.uploadStagingDir, { recursive: true });
        cancellation.signal.throwIfAborted();
        await this.encode(source.filePath, stagedPath);
        if (this.stopping) throw new Error("Encode worker stopped");
        cancellation.signal.throwIfAborted();
        // Once publishing starts, job and output must commit together.
        this.activeEncode = null;

        await tx.transaction(async (publish) => {
          const episode = await this.catalog.lockEpisode(
            publish,
            job.episodeId,
          );
          const currentInput = await this.catalog.requireEpisodeVideo(publish, {
            episodeId: job.episodeId,
            videoId: job.inputVideoId,
          });
          const stem = basename(
            source.media.originalName,
            extname(source.media.originalName),
          );
          const media = await this.media.registerGeneratedFile(
            stagedPath,
            {
              kind: "video",
              originalName: `${stem}-${job.preset}.mp4`,
              contentType: "video/mp4",
              extension: ".mp4",
            },
            publish,
            job.id,
          );
          const output = await this.catalog.addEpisodeVideo(
            job.episodeId,
            {
              mediaFileId: media.id,
              audioLanguage:
                currentInput.audioLanguage ?? episode.seriesLanguage,
              label: job.preset,
            },
            publish,
          );
          await publish
            .update(encodeVideoJobTable)
            .set({ outputVideoId: output.id, status: "completed", error: null })
            .where(eq(encodeVideoJobTable.id, job.id));
        });
      } catch (error) {
        if (cancellation.signal.aborted) {
          await tx
            .delete(encodeVideoJobTable)
            .where(eq(encodeVideoJobTable.id, job.id));
          return;
        }
        this.activeEncode = null;
        if (this.stopping) throw error;
        await this.media.removeStoredVideoFile(`${job.id}.mp4`);
        await tx
          .update(encodeVideoJobTable)
          .set({
            status: "failed",
            error: (error instanceof Error
              ? error.message
              : "Video encoding failed"
            ).slice(0, 500),
          })
          .where(eq(encodeVideoJobTable.id, job.id));
      } finally {
        this.activeEncode = null;
        await fs.rm(stagedPath, { force: true });
      }
    });
  }

  private async encode(sourcePath: string, stagedPath: string): Promise<void> {
    if (this.stopping) throw new Error("Encode worker stopped");
    const child = Bun.spawn(
      [
        this.config.ffmpegPath,
        "-nostdin",
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-protocol_whitelist",
        "file",
        "-f",
        "mov",
        "-i",
        sourcePath,
        "-map",
        "0:V:0",
        "-map",
        "0:a?",
        "-vf",
        "scale=-2:trunc(min(720\\,ih)/2)*2",
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        stagedPath,
      ],
      { stdout: "ignore", stderr: "pipe" },
    );
    this.stopEncoding = () => child.kill();
    try {
      const [code, stderr] = await Promise.all([
        child.exited,
        new Response(child.stderr).text(),
      ]);
      if (code !== 0) {
        const detail = stderr.trim().split("\n").at(-1);
        throw new Error(
          detail
            ? `Video encode failed: ${detail}`
            : `Video encode failed (exit ${code})`,
        );
      }
    } finally {
      this.stopEncoding = null;
    }
  }
}

const logger = Logger.for(VideoEncodeService);
