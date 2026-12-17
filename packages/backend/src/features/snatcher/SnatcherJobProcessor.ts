import * as fs from "node:fs/promises";
import { relative, resolve, sep } from "node:path";
import {
  type SnatchJob,
  type SnatcherTransfer,
  type Uuid,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { serializeError } from "serialize-error";
import { CatalogService } from "@/features/catalog/CatalogService";
import { Logger } from "@/lib/Logger";
import { Config } from "@/shared/Config";
import { DB, type DrizzleDb } from "@/shared/Db";
import type { OnDeinit } from "@/shared/OnDeinit";
import type { OnInit } from "@/shared/OnInit";
import {
  SnatcherDisabledError,
  SnatcherUnavailableError,
} from "./errors";
import { MediaImportService } from "./MediaImportService";
import { snatchJobAssignmentTable } from "./model/snatchJobAssignmentTable";
import { snatchJobTable } from "./model/snatchJobTable";
import { snatchReservationTable } from "./model/snatchReservationTable";
import { SnatchJobService } from "./SnatchJobService";
import { SnatcherClient } from "./SnatcherClient";

const POLL_INTERVAL_MS = 3_000;
const ACTIVE_STATUSES = [
  "queued",
  "downloading",
  "processing",
  "publishing",
] as const;

@injectable()
export class SnatcherJobProcessor implements OnInit, OnDeinit {
  private timer: ReturnType<typeof setInterval> | null = null;
  private currentTick: Promise<void> | null = null;

  constructor(
    private readonly config: Config = inject(Config),
    private readonly db: DrizzleDb = inject(DB),
    private readonly client: SnatcherClient = inject(SnatcherClient),
    private readonly jobs: SnatchJobService = inject(SnatchJobService),
    private readonly catalog: CatalogService = inject(CatalogService),
    private readonly mediaImport: MediaImportService = inject(MediaImportService),
  ) {}

  async init(): Promise<void> {
    await this.db
      .update(snatchJobAssignmentTable)
      .set({ status: "pending", error: null, updatedAt: new Date() })
      .where(eq(snatchJobAssignmentTable.status, "processing"));
    if (!this.config.snatcherUrl) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, POLL_INTERVAL_MS);
    (this.timer as { unref?: () => void }).unref?.();
  }

  async deinit(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.currentTick) {
      await this.currentTick.catch(() => {});
    }
  }

  tick(): Promise<void> {
    if (this.currentTick) return this.currentTick;
    this.currentTick = this.runTick().finally(() => {
      this.currentTick = null;
    });
    return this.currentTick;
  }

  private async runTick(): Promise<void> {
    const activeJobs = await this.db
      .select({ id: snatchJobTable.id })
      .from(snatchJobTable)
      .where(inArray(snatchJobTable.status, [...ACTIVE_STATUSES]))
      .orderBy(asc(snatchJobTable.createdAt));
    for (const active of activeJobs) {
      try {
        const job = await this.jobs.getJob(active.id as Uuid);
        if (
          job.status === "cancelled" ||
          job.status === "published" ||
          job.status === "failed"
        ) {
          continue;
        }
        await this.processJob(job);
      } catch (error) {
        if (
          error instanceof SnatcherDisabledError ||
          error instanceof SnatcherUnavailableError
        ) {
          logger.debug("Snatcher unavailable while polling jobs", {
            jobId: active.id,
          });
          continue;
        }
        logger.warn("Failed to process snatch job", {
          jobId: active.id,
          error: serializeError(error),
        });
      }
    }
  }

  private async processJob(job: SnatchJob): Promise<void> {
    let status = job.status;
    if (status === "queued") {
      await this.client.putJob(job.id, {
        releaseId: job.releaseId,
        infoHash: job.infoHash,
      });
      await this.updateJob(job.id, {
        status: "downloading",
        error: null,
        updatedAt: new Date(),
      });
      status = "downloading";
    }

    if (status !== "downloading" && status !== "processing" && status !== "publishing") {
      return;
    }
    const transfer = await this.client.getTransfer(job.infoHash);
    const current = await this.getJobRow(job.id);
    if (!current) return;
    if (
      current.status === "cancelled" ||
      current.status === "published" ||
      current.status === "failed"
    ) {
      return;
    }
    const allComplete =
      transfer.files.length > 0 &&
      transfer.files.every((file) => file.complete);

    if (current.status === "downloading" || current.status === "processing") {
      if (transfer.state === "error") {
        await this.failJob(
          job.id,
          transfer.error ?? "The torrent transfer failed",
          transfer.downloadedBytes,
        );
        return;
      }
      if (transfer.state === "stopped" && !allComplete) {
        await this.failJob(
          job.id,
          "The torrent was stopped before all files finished downloading",
          transfer.downloadedBytes,
        );
        return;
      }
      if (!allComplete) {
        await this.updateJob(job.id, {
          status: "downloading",
          downloadedBytes: transfer.downloadedBytes,
          error: null,
          updatedAt: new Date(),
        });
        return;
      }
      if (current.status === "downloading") {
        await this.updateJob(job.id, {
          status: "processing",
          downloadedBytes: job.sizeBytes,
          error: null,
          updatedAt: new Date(),
        });
        return;
      }
      await this.updateJob(job.id, {
        status: "publishing",
        downloadedBytes: job.sizeBytes,
        error: null,
        updatedAt: new Date(),
      });
      status = "publishing";
    }

    if (status === "publishing" || current.status === "publishing") {
      await this.publishAssignments(job, transfer);
    }
  }

  private async publishAssignments(
    job: SnatchJob,
    transfer: SnatcherTransfer,
  ): Promise<void> {
    const freshJob = await this.jobs.getJob(job.id);
    if (freshJob.status !== "publishing") return;
    for (const assignment of freshJob.assignments) {
      if (assignment.status !== "pending") continue;
      const currentStatus = await this.getJobRow(freshJob.id);
      if (!currentStatus || currentStatus.status === "cancelled") return;
      if (currentStatus.status !== "publishing") return;
      const file = transfer.files.find(
        (candidate) => candidate.index === assignment.fileIndex,
      );
      if (!file) {
        await this.failAssignment(
          freshJob.id,
          assignment.fileIndex,
          "The assigned release file is missing from the transfer",
        );
        continue;
      }
      if (!file.complete) {
        await this.failAssignment(
          freshJob.id,
          assignment.fileIndex,
          "The assigned release file has not finished downloading",
        );
        continue;
      }
      let sourcePath: string;
      try {
        sourcePath = this.resolveSourcePath(freshJob.infoHash, file.downloadPath);
        const stat = await fs.stat(sourcePath);
        if (!stat.isFile() || stat.size <= 0) {
          throw new Error("The downloaded file is empty or not a regular file");
        }
      } catch (error) {
        await this.failAssignment(
          freshJob.id,
          assignment.fileIndex,
          error instanceof Error ? error.message : "Downloaded file is missing",
        );
        continue;
      }
      const now = new Date();
      await this.db
        .update(snatchJobAssignmentTable)
        .set({ status: "processing", error: null, updatedAt: now })
        .where(
          and(
            eq(snatchJobAssignmentTable.jobId, freshJob.id),
            eq(snatchJobAssignmentTable.fileIndex, assignment.fileIndex),
          ),
        );
      try {
        const media = await this.mediaImport.convertAndStoreVideo(
          sourcePath,
          file.relativePath,
        );
        const statusAfterConvert = await this.getJobRow(freshJob.id);
        if (!statusAfterConvert || statusAfterConvert.status === "cancelled") {
          return;
        }
        const episode = await this.catalog.createEpisode({
          seasonId: assignment.seasonId,
          episodeNumber: assignment.episodeNumber,
          title: null,
          videoMediaId: media.id,
        });
        try {
          const subtitles = await this.mediaImport.extractSubtitles(
            sourcePath,
            file.relativePath,
          );
          for (const subtitle of subtitles) {
            try {
              await this.catalog.addSubtitleTrack(episode.id, {
                languageTag: subtitle.languageTag,
                label: subtitle.label,
                mediaId: subtitle.media.id,
              });
            } catch (error) {
              logger.warn("Failed to attach extracted subtitle", {
                episodeId: episode.id,
                error: serializeError(error),
              });
            }
          }
        } catch (error) {
          logger.warn("Failed to extract subtitles from snatched video", {
            sourcePath,
            error: serializeError(error),
          });
        }
        const publishedAt = new Date();
        await this.db
          .update(snatchJobAssignmentTable)
          .set({
            status: "published",
            episodeId: episode.id,
            error: null,
            updatedAt: publishedAt,
          })
          .where(
            and(
              eq(snatchJobAssignmentTable.jobId, freshJob.id),
              eq(snatchJobAssignmentTable.fileIndex, assignment.fileIndex),
            ),
          );
        await this.db
          .delete(snatchReservationTable)
          .where(
            and(
              eq(snatchReservationTable.jobId, freshJob.id),
              eq(snatchReservationTable.seasonId, assignment.seasonId),
              eq(
                snatchReservationTable.episodeNumber,
                assignment.episodeNumber,
              ),
            ),
          );
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Failed to publish episode";
        await this.failAssignment(
          freshJob.id,
          assignment.fileIndex,
          message,
        );
      }
    }

    const latestJob = await this.getJobRow(freshJob.id);
    if (!latestJob || latestJob.status !== "publishing") return;
    const assignments = await this.db
      .select()
      .from(snatchJobAssignmentTable)
      .where(eq(snatchJobAssignmentTable.jobId, freshJob.id))
      .orderBy(asc(snatchJobAssignmentTable.fileIndex));
    const failed = assignments.filter((item) => item.status === "failed");
    if (failed.length > 0) {
      const firstError = failed[0]?.error;
      await this.updateJob(freshJob.id, {
        status: "failed",
        error: `${failed.length} of ${assignments.length} episodes failed to publish${
          firstError ? `: ${firstError}` : ""
        }`,
        updatedAt: new Date(),
      });
      return;
    }
    const allPublished =
      assignments.length > 0 &&
      assignments.every((item) => item.status === "published");
    if (allPublished) {
      await this.updateJob(freshJob.id, {
        status: "published",
        error: null,
        updatedAt: new Date(),
      });
    }
  }

  private resolveSourcePath(infoHash: string, downloadPath: string): string {
    const root = resolve(this.config.snatcherDownloadRoot);
    const candidate = resolve(
      root,
      infoHash.toLowerCase(),
      downloadPath,
    );
    const rel = relative(root, candidate);
    if (rel.startsWith("..") || rel === "" || rel.startsWith(sep)) {
      throw new Error("Invalid downloaded file path");
    }
    return candidate;
  }

  private async failAssignment(
    jobId: Uuid,
    fileIndex: number,
    message: string,
  ): Promise<void> {
    await this.db
      .update(snatchJobAssignmentTable)
      .set({
        status: "failed",
        error: truncateError(message),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(snatchJobAssignmentTable.jobId, jobId),
          eq(snatchJobAssignmentTable.fileIndex, fileIndex),
        ),
      );
  }

  private async failJob(
    jobId: Uuid,
    message: string,
    downloadedBytes?: number,
  ): Promise<void> {
    await this.updateJob(jobId, {
      status: "failed",
      error: truncateError(message),
      ...(downloadedBytes === undefined ? {} : { downloadedBytes }),
      updatedAt: new Date(),
    });
  }

  private async updateJob(
    jobId: Uuid,
    values: Partial<typeof snatchJobTable.$inferInsert>,
  ): Promise<void> {
    await this.db
      .update(snatchJobTable)
      .set(values)
      .where(
        and(
          eq(snatchJobTable.id, jobId),
          ne(snatchJobTable.status, "cancelled"),
        ),
      );
  }

  private async getJobRow(jobId: Uuid) {
    const [row] = await this.db
      .select()
      .from(snatchJobTable)
      .where(eq(snatchJobTable.id, jobId))
      .limit(1);
    return row ?? null;
  }
}

function truncateError(message: string): string {
  const trimmed = message.trim() || "Unknown error";
  return trimmed.length > 1000 ? `${trimmed.slice(0, 997)}...` : trimmed;
}

const logger = Logger.for(SnatcherJobProcessor);
