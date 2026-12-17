import {
  assertNever,
  type CreateSnatchRequest,
  generateId,
  type SnatchJob,
  type SnatchJobAssignment,
  SnatchTarget,
  snatcherReleaseIdFromUrl,
  snatcherReleaseFileKind,
  type SnatcherRelease,
  type Uuid,
} from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { and, asc, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import * as v from "valibot";
import { animeTable } from "@/features/catalog/model/animeTable";
import { episodeTable } from "@/features/catalog/model/episodeTable";
import { seasonTable } from "@/features/catalog/model/seasonTable";
import { isUniqueViolation } from "@/lib/postgresErrors";
import { DB, type DrizzleDb } from "@/shared/Db";
import {
  InvalidSnatchRequestError,
  SnatchAssignmentConflictError,
  SnatchJobNotRetryableError,
  SnatchJobNotFoundError,
} from "./errors";
import { snatchJobAssignmentTable } from "./model/snatchJobAssignmentTable";
import { snatchJobTable } from "./model/snatchJobTable";
import { snatchReservationTable } from "./model/snatchReservationTable";
import { SnatcherClient } from "./SnatcherClient";

@injectable()
export class SnatchJobService {
  constructor(
    private readonly db: DrizzleDb = inject(DB),
    private readonly client: SnatcherClient = inject(SnatcherClient),
  ) {}

  async inspectRelease(url: string): Promise<SnatcherRelease> {
    const releaseId = snatcherReleaseIdFromUrl(url);
    if (releaseId === null) {
      throw new InvalidSnatchRequestError(
        "Paste a Nyaa release link like https://nyaa.si/view/123456",
      );
    }
    return this.client.inspectRelease(releaseId);
  }

  async listJobs(): Promise<SnatchJob[]> {
    const jobRows = await this.db
      .select()
      .from(snatchJobTable)
      .orderBy(desc(snatchJobTable.updatedAt), desc(snatchJobTable.createdAt));
    if (jobRows.length === 0) return [];
    const assignmentRows = await this.db
      .select()
      .from(snatchJobAssignmentTable)
      .orderBy(asc(snatchJobAssignmentTable.fileIndex));
    const byJob = new Map<string, SnatchJobAssignment[]>();
    for (const row of assignmentRows) {
      const list = byJob.get(row.jobId) ?? [];
      list.push(mapAssignment(row));
      byJob.set(row.jobId, list);
    }
    return jobRows.map((row) => mapJob(row, byJob.get(row.id) ?? []));
  }

  async getJob(jobId: Uuid): Promise<SnatchJob> {
    const [row] = await this.db
      .select()
      .from(snatchJobTable)
      .where(eq(snatchJobTable.id, jobId))
      .limit(1);
    if (!row) throw new SnatchJobNotFoundError({ id: jobId });
    const assignments = await this.db
      .select()
      .from(snatchJobAssignmentTable)
      .where(eq(snatchJobAssignmentTable.jobId, jobId))
      .orderBy(asc(snatchJobAssignmentTable.fileIndex));
    return mapJob(row, assignments.map(mapAssignment));
  }

  async createJob(input: CreateSnatchRequest): Promise<SnatchJob> {
    const release = await this.client.inspectRelease(input.releaseId);
    if (
      release.infoHash.toLowerCase() !== input.infoHash.toLowerCase()
    ) {
      throw new InvalidSnatchRequestError(
        "The release changed since it was inspected. Inspect the link again.",
      );
    }
    const validated = await this.validateAssignments(input, release);
    const jobId = generateId();
    const now = new Date();
    try {
      await this.db.transaction(async (tx) => {
        await tx.insert(snatchJobTable).values({
          id: jobId,
          releaseId: release.releaseId,
          releaseTitle: release.title,
          infoHash: release.infoHash.toLowerCase(),
          sizeBytes: release.sizeBytes,
          target: input.target,
          status: "queued",
          downloadedBytes: 0,
          error: null,
          createdAt: now,
          updatedAt: now,
        });
        await tx.insert(snatchJobAssignmentTable).values(
          validated.map((item) => ({
            jobId,
            fileIndex: item.fileIndex,
            relativePath: item.relativePath,
            seasonId: item.seasonId,
            episodeNumber: item.episodeNumber,
            status: "pending" as const,
            episodeId: null,
            error: null,
            createdAt: now,
            updatedAt: now,
          })),
        );
        await tx.insert(snatchReservationTable).values(
          validated.map((item) => ({
            jobId,
            seasonId: item.seasonId,
            episodeNumber: item.episodeNumber,
            createdAt: now,
          })),
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new SnatchAssignmentConflictError(
          "One or more selected episodes already exist or are reserved by another job",
        );
      }
      throw error;
    }
    return this.getJob(jobId);
  }

  async cancelJob(jobId: Uuid): Promise<SnatchJob> {
    await this.db.transaction(async (tx) => {
      const [cancelled] = await tx
        .update(snatchJobTable)
        .set({
          status: "cancelled",
          claimToken: null,
          error: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(snatchJobTable.id, jobId),
            notInArray(snatchJobTable.status, ["published", "cancelled"]),
          ),
        )
        .returning({ id: snatchJobTable.id });
      if (!cancelled) return;
      await tx
        .delete(snatchReservationTable)
        .where(eq(snatchReservationTable.jobId, jobId));
    });
    const job = await this.getJob(jobId);
    if (job.status === "published") {
      throw new SnatchJobNotRetryableError("Published jobs cannot be cancelled");
    }
    return job;
  }

  async retryJob(jobId: Uuid): Promise<SnatchJob> {
    const now = new Date();
    const retried = await this.db.transaction(async (tx) => {
      const [job] = await tx
        .update(snatchJobTable)
        .set({
          status: "queued",
          claimToken: null,
          nextPollAt: sql`now()`,
          error: null,
          updatedAt: now,
        })
        .where(
          and(eq(snatchJobTable.id, jobId), eq(snatchJobTable.status, "failed")),
        )
        .returning({ id: snatchJobTable.id });
      if (!job) return false;
      await tx
        .update(snatchJobAssignmentTable)
        .set({ status: "pending", error: null, updatedAt: now })
        .where(
          and(
            eq(snatchJobAssignmentTable.jobId, jobId),
            eq(snatchJobAssignmentTable.status, "failed"),
          ),
        );
      return true;
    });
    const job = await this.getJob(jobId);
    if (!retried) {
      throw new SnatchJobNotRetryableError("Only failed jobs can be retried");
    }
    return job;
  }

  private async validateAssignments(
    input: CreateSnatchRequest,
    release: SnatcherRelease,
  ) {
    const target = v.parse(SnatchTarget, input.target);
    const assignments = input.assignments;
    if (assignments.length === 0) {
      throw new InvalidSnatchRequestError("Select at least one episode to publish");
    }

    const seenFiles = new Set<number>();
    const seenDestinations = new Set<string>();
    for (const assignment of assignments) {
      if (seenFiles.has(assignment.fileIndex)) {
        throw new InvalidSnatchRequestError(
          "The same source file cannot be assigned twice",
        );
      }
      seenFiles.add(assignment.fileIndex);
      const file = release.files.find(
        (candidate) => candidate.index === assignment.fileIndex,
      );
      if (!file) {
        throw new InvalidSnatchRequestError(
          `Release file ${assignment.fileIndex} was not found`,
        );
      }
      if (snatcherReleaseFileKind(file) !== "video") {
        throw new InvalidSnatchRequestError(
          `Release file '${file.relativePath}' is not a video file`,
        );
      }
      const destinationKey = `${assignment.seasonId}:${assignment.episodeNumber}`;
      if (seenDestinations.has(destinationKey)) {
        throw new InvalidSnatchRequestError(
          "Each destination episode can only be assigned once",
        );
      }
      seenDestinations.add(destinationKey);
    }

    const seasonIds = [
      ...new Set(
        assignments
          .map((assignment) => assignment.seasonId)
          .concat(
            target.type === "series" ? [] : [target.seasonId],
          ),
      ),
    ];
    const seasons = await this.db
      .select({
        id: seasonTable.id,
        animeId: seasonTable.animeId,
      })
      .from(seasonTable)
      .where(inArray(seasonTable.id, seasonIds));
    const seasonsById = new Map(seasons.map((season) => [season.id, season]));
    if (seasonsById.size !== seasonIds.length) {
      throw new InvalidSnatchRequestError(
        "One or more selected seasons no longer exist",
      );
    }

    switch (target.type) {
      case "episode": {
        const only = assignments[0];
        if (
          assignments.length !== 1 ||
          !only ||
          only.seasonId !== target.seasonId ||
          only.episodeNumber !== target.episodeNumber
        ) {
          throw new InvalidSnatchRequestError(
            "An episode snatch must assign exactly one video to the selected episode",
          );
        }
        break;
      }
      case "episodeRange": {
        if (target.from >= target.through) {
          throw new InvalidSnatchRequestError(
            "The ending episode must be greater than the starting episode",
          );
        }
        if (assignments.some((assignment) => assignment.seasonId !== target.seasonId)) {
          throw new InvalidSnatchRequestError(
            "Every episode in a range must belong to the selected season",
          );
        }
        const expected = target.through - target.from + 1;
        if (assignments.length !== expected) {
          throw new InvalidSnatchRequestError(
            `Assign a video for every episode from ${target.from} through ${target.through}`,
          );
        }
        const numbers = new Set(
          assignments.map((assignment) => assignment.episodeNumber),
        );
        for (let n = target.from; n <= target.through; n += 1) {
          if (!numbers.has(n)) {
            throw new InvalidSnatchRequestError(
              `Assign a video for every episode from ${target.from} through ${target.through}`,
            );
          }
        }
        break;
      }
      case "series": {
        const [anime] = await this.db
          .select({ id: animeTable.id })
          .from(animeTable)
          .where(eq(animeTable.id, target.animeId))
          .limit(1);
        if (!anime) {
          throw new InvalidSnatchRequestError(
            "The selected anime no longer exists",
          );
        }
        for (const assignment of assignments) {
          const season = seasonsById.get(assignment.seasonId);
          if (!season || season.animeId !== target.animeId) {
            throw new InvalidSnatchRequestError(
              "Every assigned season must belong to the selected anime",
            );
          }
        }
        break;
      }
      default:
        return assertNever(target);
    }

    const destinationKeys = new Set(assignments.map((a) => `${a.seasonId}:${a.episodeNumber}`));
    const existingEpisodes = await this.db
      .select({
        seasonId: episodeTable.seasonId,
        episodeNumber: episodeTable.episodeNumber,
      })
      .from(episodeTable)
      .where(inArray(episodeTable.seasonId, seasonIds));
    for (const episode of existingEpisodes) {
      if (destinationKeys.has(`${episode.seasonId}:${episode.episodeNumber}`)) {
        throw new SnatchAssignmentConflictError(
          `Episode ${episode.episodeNumber} is already published in that season`,
        );
      }
    }
    const existingReservations = await this.db
      .select({
        seasonId: snatchReservationTable.seasonId,
        episodeNumber: snatchReservationTable.episodeNumber,
      })
      .from(snatchReservationTable)
      .where(inArray(snatchReservationTable.seasonId, seasonIds));
    for (const reservation of existingReservations) {
      if (
        destinationKeys.has(
          `${reservation.seasonId}:${reservation.episodeNumber}`,
        )
      ) {
        throw new SnatchAssignmentConflictError(
          `Episode ${reservation.episodeNumber} is already reserved by another active job`,
        );
      }
    }

    return assignments.map((assignment) => {
      const file = release.files.find(
        (candidate) => candidate.index === assignment.fileIndex,
      )!;
      return {
        fileIndex: assignment.fileIndex,
        relativePath: file.relativePath,
        seasonId: assignment.seasonId,
        episodeNumber: assignment.episodeNumber,
      };
    });
  }
}

function mapJob(
  row: typeof snatchJobTable.$inferSelect,
  assignments: SnatchJobAssignment[],
): SnatchJob {
  return {
    id: row.id as Uuid,
    releaseId: Number(row.releaseId),
    releaseTitle: row.releaseTitle,
    infoHash: row.infoHash,
    sizeBytes: Number(row.sizeBytes),
    target: v.parse(SnatchTarget, row.target),
    status: row.status,
    downloadedBytes: Number(row.downloadedBytes),
    error: row.error,
    assignments,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapAssignment(
  row: typeof snatchJobAssignmentTable.$inferSelect,
): SnatchJobAssignment {
  return {
    fileIndex: row.fileIndex,
    relativePath: row.relativePath,
    seasonId: row.seasonId as Uuid,
    episodeNumber: row.episodeNumber,
    status: row.status,
    episodeId: (row.episodeId as Uuid | null) ?? null,
    error: row.error,
  };
}
