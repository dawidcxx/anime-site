import { randomUUID } from "node:crypto";
import * as fs from "node:fs/promises";
import { relative, resolve, sep } from "node:path";
import type { SnatcherTransfer, Uuid } from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { and, asc, eq, gt, lte, sql } from "drizzle-orm";
import { serializeError } from "serialize-error";
import { CatalogService } from "@/features/catalog/CatalogService";
import { Logger } from "@/lib/Logger";
import { Config } from "@/shared/Config";
import { DB, type DrizzleDb, type DrizzleTransaction } from "@/shared/Db";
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
const CLAIM_RENEWAL_MS = 15_000;
const CLAIM_EXPIRY = sql`clock_timestamp() + interval '1 minute'`;

type JobClaim = {
  id: Uuid;
  token: string;
};

type PollJob = Pick<
  typeof snatchJobTable.$inferSelect,
  "status" | "releaseId" | "infoHash" | "sizeBytes"
>;

class JobClaimLost extends Error {}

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
    this.currentTick = this.runTick()
      .catch((error: unknown) => {
        logger.warn("Failed to poll snatch jobs", {
          error: serializeError(error),
        });
      })
      .finally(() => {
        this.currentTick = null;
      });
    return this.currentTick;
  }

  private async runTick(): Promise<void> {
    // Take one cutoff per sweep so rescheduled jobs wait for the next tick.
    const [clock] = await this.db.execute<{ cutoff: string }>(
      sql`select statement_timestamp()::text as cutoff`,
    );
    if (!clock) return;
    while (true) {
      const claimed = await this.claimJob(clock.cutoff);
      if (!claimed) return;
      const { claim, job } = claimed;
      try {
        await this.runClaim(claim, clock.cutoff, () =>
          this.processJob(claim, job),
        );
      } catch (error) {
        if (error instanceof JobClaimLost) continue;
        if (
          error instanceof SnatcherDisabledError ||
          error instanceof SnatcherUnavailableError
        ) {
          logger.debug("Snatcher unavailable while polling jobs", {
            jobId: claim.id,
          });
          continue;
        }
        logger.warn("Failed to process snatch job", {
          jobId: claim.id,
          error: serializeError(error),
        });
      }
    }
  }

  private async claimJob(cutoff: string) {
    return this.db.transaction(async (tx) => {
      const [job] = await tx
        .select({
          id: snatchJobTable.id,
          status: snatchJobTable.status,
          releaseId: snatchJobTable.releaseId,
          infoHash: snatchJobTable.infoHash,
          sizeBytes: snatchJobTable.sizeBytes,
        })
        .from(snatchJobTable)
        .where(
          and(
            // Match the partial index predicate in 004_snatch_job_claims.sql.
            sql`${snatchJobTable.status} in ('queued', 'downloading', 'processing', 'publishing')`,
            lte(snatchJobTable.nextPollAt, sql`${cutoff}::timestamptz`),
          ),
        )
        .orderBy(
          snatchJobTable.nextPollAt,
          snatchJobTable.createdAt,
          snatchJobTable.id,
        )
        .limit(1)
        .for("update", { skipLocked: true });
      if (!job) return null;

      const claim: JobClaim = { id: job.id as Uuid, token: randomUUID() };
      await tx
        .update(snatchJobTable)
        .set({ claimToken: claim.token, nextPollAt: CLAIM_EXPIRY })
        .where(eq(snatchJobTable.id, claim.id));
      if (job.status === "publishing") {
        await tx
          .update(snatchJobAssignmentTable)
          .set({ status: "pending", error: null, updatedAt: new Date() })
          .where(
            and(
              eq(snatchJobAssignmentTable.jobId, claim.id),
              eq(snatchJobAssignmentTable.status, "processing"),
            ),
          );
      }
      return { claim, job };
    });
  }

  private async runClaim(
    claim: JobClaim,
    cutoff: string,
    work: () => Promise<void>,
  ): Promise<void> {
    let renewal: Promise<void> | null = null;
    const timer = setInterval(() => {
      if (renewal) return;
      renewal = this.renewClaim(claim)
        .catch((error: unknown) => {
          logger.warn("Failed to renew snatch job claim", {
            jobId: claim.id,
            error: serializeError(error),
          });
        })
        .finally(() => {
          renewal = null;
        });
    }, CLAIM_RENEWAL_MS);
    try {
      await work();
    } finally {
      clearInterval(timer);
      await renewal;
      await this.db
        .update(snatchJobTable)
        .set({
          claimToken: null,
          nextPollAt: sql`greatest(
            clock_timestamp(),
            ${cutoff}::timestamptz + ${POLL_INTERVAL_MS} * interval '1 millisecond'
          )`,
        })
        .where(this.ownsClaim(claim));
    }
  }

  private async renewClaim(claim: JobClaim): Promise<void> {
    await this.db
      .update(snatchJobTable)
      .set({ nextPollAt: CLAIM_EXPIRY })
      .where(this.ownsClaim(claim));
  }

  private ownsClaim(claim: JobClaim) {
    return and(
      eq(snatchJobTable.id, claim.id),
      eq(snatchJobTable.claimToken, claim.token),
      gt(snatchJobTable.nextPollAt, sql`clock_timestamp()`),
    );
  }

  private async withClaim<T>(
    claim: JobClaim,
    work: (tx: DrizzleTransaction) => Promise<T>,
  ): Promise<T> {
    return this.db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ id: snatchJobTable.id })
        .from(snatchJobTable)
        .where(this.ownsClaim(claim))
        .for("update");
      if (!owner) throw new JobClaimLost();
      return work(tx);
    });
  }

  private async processJob(claim: JobClaim, job: PollJob): Promise<void> {
    let status = job.status;
    if (status === "queued") {
      await this.client.putJob(claim.id, {
        releaseId: job.releaseId,
        infoHash: job.infoHash,
      });
      await this.updateJob(claim, {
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
    const allComplete =
      transfer.files.length > 0 &&
      transfer.files.every((file) => file.complete);

    if (status === "downloading" || status === "processing") {
      if (transfer.state === "error") {
        await this.failJob(
          claim,
          transfer.error ?? "The torrent transfer failed",
          transfer.downloadedBytes,
        );
        return;
      }
      if (transfer.state === "stopped" && !allComplete) {
        await this.failJob(
          claim,
          "The torrent was stopped before all files finished downloading",
          transfer.downloadedBytes,
        );
        return;
      }
      if (!allComplete) {
        await this.updateJob(claim, {
          status: "downloading",
          downloadedBytes: transfer.downloadedBytes,
          error: null,
          updatedAt: new Date(),
        });
        return;
      }
      if (status === "downloading") {
        await this.updateJob(claim, {
          status: "processing",
          downloadedBytes: job.sizeBytes,
          error: null,
          updatedAt: new Date(),
        });
        return;
      }
      await this.updateJob(claim, {
        status: "publishing",
        downloadedBytes: job.sizeBytes,
        error: null,
        updatedAt: new Date(),
      });
    }

    await this.publishAssignments(claim, transfer);
  }

  private async publishAssignments(
    claim: JobClaim,
    transfer: SnatcherTransfer,
  ): Promise<void> {
    const job = await this.jobs.getJob(claim.id);
    if (job.status !== "publishing") return;
    for (const assignment of job.assignments) {
      if (assignment.status !== "pending") continue;
      const file = transfer.files.find(
        (candidate) => candidate.index === assignment.fileIndex,
      );
      if (!file) {
        await this.failAssignment(
          claim,
          assignment.fileIndex,
          "The assigned release file is missing from the transfer",
        );
        continue;
      }
      if (!file.complete) {
        await this.failAssignment(
          claim,
          assignment.fileIndex,
          "The assigned release file has not finished downloading",
        );
        continue;
      }
      let sourcePath: string;
      try {
        sourcePath = this.resolveSourcePath(job.infoHash, file.downloadPath);
        const stat = await fs.stat(sourcePath);
        if (!stat.isFile() || stat.size <= 0) {
          throw new Error("The downloaded file is empty or not a regular file");
        }
      } catch (error) {
        await this.failAssignment(
          claim,
          assignment.fileIndex,
          error instanceof Error ? error.message : "Downloaded file is missing",
        );
        continue;
      }
      const assignmentKey = and(
        eq(snatchJobAssignmentTable.jobId, claim.id),
        eq(snatchJobAssignmentTable.fileIndex, assignment.fileIndex),
      );
      await this.withClaim(claim, async (tx) => {
        await tx
          .update(snatchJobAssignmentTable)
          .set({ status: "processing", error: null, updatedAt: new Date() })
          .where(assignmentKey);
      });
      try {
        const media = await this.mediaImport.convertAndStoreVideo(
          sourcePath,
          file.relativePath,
        );
        const episode = await this.withClaim(claim, async (tx) => {
          const episode = await this.catalog.createEpisode(
            {
              seasonId: assignment.seasonId,
              episodeNumber: assignment.episodeNumber,
              title: null,
              videoMediaId: media.id,
            },
            tx,
          );
          await tx
            .update(snatchJobAssignmentTable)
            .set({
              status: "published",
              episodeId: episode.id,
              error: null,
              updatedAt: new Date(),
            })
            .where(assignmentKey);
          await tx
            .delete(snatchReservationTable)
            .where(
              and(
                eq(snatchReservationTable.jobId, claim.id),
                eq(snatchReservationTable.seasonId, assignment.seasonId),
                eq(
                  snatchReservationTable.episodeNumber,
                  assignment.episodeNumber,
                ),
              ),
            );
          return episode;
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
      } catch (error) {
        if (error instanceof JobClaimLost) throw error;
        const message =
          error instanceof Error ? error.message : "Failed to publish episode";
        await this.failAssignment(
          claim,
          assignment.fileIndex,
          message,
        );
      }
    }

    const assignments = await this.db
      .select()
      .from(snatchJobAssignmentTable)
      .where(eq(snatchJobAssignmentTable.jobId, claim.id))
      .orderBy(asc(snatchJobAssignmentTable.fileIndex));
    const failed = assignments.filter((item) => item.status === "failed");
    if (failed.length > 0) {
      const firstError = failed[0]?.error;
      await this.updateJob(claim, {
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
      await this.updateJob(claim, {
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
    claim: JobClaim,
    fileIndex: number,
    message: string,
  ): Promise<void> {
    await this.withClaim(claim, async (tx) => {
      await tx
        .update(snatchJobAssignmentTable)
        .set({
          status: "failed",
          error: truncateError(message),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(snatchJobAssignmentTable.jobId, claim.id),
            eq(snatchJobAssignmentTable.fileIndex, fileIndex),
          ),
        );
    });
  }

  private async failJob(
    claim: JobClaim,
    message: string,
    downloadedBytes?: number,
  ): Promise<void> {
    await this.updateJob(claim, {
      status: "failed",
      error: truncateError(message),
      ...(downloadedBytes === undefined ? {} : { downloadedBytes }),
      updatedAt: new Date(),
    });
  }

  private async updateJob(
    claim: JobClaim,
    values: Pick<
      typeof snatchJobTable.$inferInsert,
      "status" | "error" | "downloadedBytes" | "updatedAt"
    >,
  ): Promise<void> {
    const [updated] = await this.db
      .update(snatchJobTable)
      .set(values)
      .where(this.ownsClaim(claim))
      .returning({ id: snatchJobTable.id });
    if (!updated) throw new JobClaimLost();
  }
}

function truncateError(message: string): string {
  const trimmed = message.trim() || "Unknown error";
  return trimmed.length > 1000 ? `${trimmed.slice(0, 997)}...` : trimmed;
}

const logger = Logger.for(SnatcherJobProcessor);
