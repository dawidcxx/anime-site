import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import {
  type SnatcherRelease,
  type SnatcherTransfer,
  generateId,
  uuidFromString,
} from "@anime-site/common";
import { eq, sql } from "drizzle-orm";
import { CatalogService } from "@/features/catalog/CatalogService";
import { MediaService } from "@/features/media/MediaService";
import { mediaFileTable } from "@/features/media/model/mediaFileTable";
import { DB, type DrizzleDb } from "@/shared/Db";
import { Config } from "@/shared/Config";
import {
  getIntegrationTestContext,
  type IntegrationTestCtx,
} from "@/test/utils/integrationTestContext";
import { MediaImportService } from "./MediaImportService";
import { SnatchJobService } from "./SnatchJobService";
import { SnatcherClient } from "./SnatcherClient";
import { SnatcherJobProcessor } from "./SnatcherJobProcessor";
import { SnatchAssignmentConflictError } from "./errors";
import { snatchJobTable } from "./model/snatchJobTable";

describe("snatch job publishing integration", () => {
  let ctx: IntegrationTestCtx;

  beforeAll(async () => {
    ctx = await getIntegrationTestContext();
  });

  afterAll(async () => {
    await ctx.dispose();
  });

  test("skips a claimed job and recovers publication after its lease expires", async () => {
    const db = ctx.container.get(DB) as DrizzleDb;
    const catalog = ctx.container.get(CatalogService);
    const media = ctx.container.get(MediaService);

    const coverId = generateId();
    await db.insert(mediaFileTable).values({
      id: coverId,
      kind: "cover",
      storageKey: `cover-${coverId}.png`,
      originalName: "cover.png",
      contentType: "image/png",
      sizeBytes: 10,
    });
    const anime = await catalog.createAnime({ title: `Snatch test ${generateId()}` });
    const season = await catalog.createSeason({
      animeId: anime.id,
      seasonNumber: 1,
      displayTitle: null,
      description: "Test season",
      coverMediaId: coverId,
    });

    const infoHash = generateId().replace(/-/g, "").padEnd(40, "a").slice(0, 40);
    const release: SnatcherRelease = {
      releaseId: 987654,
      title: "[Group] Snatch Test",
      sizeBytes: 3000,
      infoHash,
      files: [
        {
          index: 0,
          relativePath: "Show - 01.mkv",
          downloadPath: "[Group] Show/Show - 01.mkv",
          sizeBytes: 1000,
        },
        {
          index: 1,
          relativePath: "Show - 02.mkv",
          downloadPath: "[Group] Show/Show - 02.mkv",
          sizeBytes: 2000,
        },
      ],
    };
    const transfer: SnatcherTransfer = {
      infoHash,
      releaseId: release.releaseId,
      title: release.title,
      sizeBytes: release.sizeBytes,
      downloadedBytes: release.sizeBytes,
      uploadedBytes: 0,
      downloadSpeed: 0,
      uploadSpeed: 0,
      ratio: 0,
      peers: 1,
      state: "seeding",
      error: null,
      files: release.files.map((file) => ({
        ...file,
        completedBytes: file.sizeBytes,
        complete: true,
      })),
    };
    const fakeClient = {
      inspectRelease: async () => release,
      putJob: async (jobId: string) => ({ jobId, infoHash }),
      getTransfer: async () => transfer,
    } as unknown as SnatcherClient;

    const jobService = new SnatchJobService(db, fakeClient);
    const created = await jobService.createJob({
      releaseId: release.releaseId,
      infoHash,
      target: {
        type: "episodeRange",
        seasonId: season.id,
        from: 1,
        through: 2,
      },
      assignments: [
        { fileIndex: 0, seasonId: season.id, episodeNumber: 1 },
        { fileIndex: 1, seasonId: season.id, episodeNumber: 2 },
      ],
    });
    expect(created.status).toBe("queued");

    await expect(
      jobService.createJob({
        releaseId: release.releaseId,
        infoHash,
        target: {
          type: "episode",
          seasonId: season.id,
          episodeNumber: 1,
        },
        assignments: [{ fileIndex: 0, seasonId: season.id, episodeNumber: 1 }],
      }),
    ).rejects.toBeInstanceOf(SnatchAssignmentConflictError);

    const downloadRoot = await fs.mkdtemp(resolve(tmpdir(), "snatch-download-"));
    try {
      for (const file of release.files) {
        const path = resolve(downloadRoot, infoHash, file.downloadPath);
        await fs.mkdir(resolve(path, ".."), { recursive: true });
        await fs.writeFile(path, new Uint8Array([1, 2, 3]));
      }
      const converting = Promise.withResolvers<void>();
      const finishConversion = Promise.withResolvers<void>();
      let conversions = 0;
      const fakeMediaImport = {
        convertAndStoreVideo: async (sourcePath: string, originalName: string) => {
          conversions += 1;
          if (conversions === 1) {
            converting.resolve();
            await finishConversion.promise;
          }
          const staged = resolve(
            media.uploadStagingDir,
            `${generateId()}.mp4`,
          );
          await fs.mkdir(media.uploadStagingDir, { recursive: true });
          await fs.writeFile(staged, new Uint8Array([4, 5, 6]));
          return media.registerGeneratedFile(staged, {
            kind: "video",
            originalName,
            contentType: "video/mp4",
            extension: ".mp4",
          });
        },
        extractSubtitles: async () => [],
      } as unknown as MediaImportService;
      const createProcessor = () => new SnatcherJobProcessor(
        new Config({
          snatcherDownloadRoot: downloadRoot,
          snatcherDataRoot: downloadRoot,
          snatcherToken: "x".repeat(32),
        }),
        db,
        fakeClient,
        jobService,
        catalog,
        fakeMediaImport,
      );
      const processor = createProcessor();
      const otherProcessor = createProcessor();
      await processor.tick();
      expect((await jobService.getJob(created.id)).status).toBe("processing");

      const makeJobDue = () => db
        .update(snatchJobTable)
        .set({ nextPollAt: sql`clock_timestamp() - interval '1 second'` })
        .where(eq(snatchJobTable.id, created.id));
      await makeJobDue();
      const originalTick = processor.tick();
      try {
        await Promise.race([converting.promise, originalTick]);
        expect(conversions).toBe(1);
        await otherProcessor.tick();
        expect(conversions).toBe(1);
        expect((await jobService.getJob(created.id)).assignments[0]?.status).toBe(
          "processing",
        );

        await makeJobDue();
        await otherProcessor.tick();
        expect(conversions).toBe(3);
      } finally {
        finishConversion.resolve();
        await originalTick;
      }

      const published = await jobService.getJob(created.id);
      expect(published.status).toBe("published");
      expect(published.assignments.every((item) => item.status === "published")).toBe(true);
      expect(
        published.assignments.every((item) => item.episodeId !== null),
      ).toBe(true);
      const seasonDetail = await catalog.getSeason({
        seasonId: uuidFromString(season.id),
      });
      expect(seasonDetail.episodes.map((episode) => episode.episodeNumber)).toEqual([
        1, 2,
      ]);
    } finally {
      await fs.rm(downloadRoot, { recursive: true, force: true });
    }
  });
});
