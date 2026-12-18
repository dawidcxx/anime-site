import { expect, test } from "bun:test";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { generateId } from "@anime-site/common";
import { MediaApi } from "@/features/media/MediaApi";
import { MediaService } from "@/features/media/MediaService";
import { mediaFileTable } from "@/features/media/model/mediaFileTable";
import { honoJsErrorHandler } from "@/lib/honoJsApiErrorHandler";
import { Logger } from "@/lib/Logger";
import { Config } from "@/shared/Config";
import { DB, type DrizzleDb } from "@/shared/Db";
import { getIntegrationTestContext } from "@/test/utils/integrationTestContext";
import { CatalogService } from "./CatalogService";
import { VideoEncodeService } from "./VideoEncodeService";

test.skipIf(!Bun.which("ffmpeg") || !Bun.which("ffprobe"))(
  "cancels waiting and active encodes, then publishes and culls video safely",
  async () => {
    const ctx = await getIntegrationTestContext();
    const root = await fs.mkdtemp(resolve(tmpdir(), "episode-encode-"));
    const defaultWorker = ctx.container.get(VideoEncodeService);
    await defaultWorker.deinit();
    try {
      const db = ctx.container.get(DB) as DrizzleDb;
      const config = new Config({ mediaRoot: root, ffmpegPath: "ffmpeg" });
      const catalog = ctx.container.get(CatalogService);
      const media = new MediaService(db, config);
      const mediaApi = new MediaApi(media, config).build();
      mediaApi.onError(honoJsErrorHandler(Logger.for("media-test")));
      const worker = new VideoEncodeService(db, config, catalog, media);
      await media.init();

      const staged = resolve(media.uploadStagingDir, "input.mp4");
      const fixture = Bun.spawnSync([
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=black:s=64x64:d=0.25",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=0.25",
        "-c:v",
        "libx264",
        "-c:a",
        "aac",
        "-shortest",
        staged,
      ]);
      if (fixture.exitCode !== 0) throw new Error(fixture.stderr.toString());
      const input = await media.registerGeneratedFile(staged, {
        kind: "video",
        originalName: "episode.mp4",
        contentType: "video/mp4",
        extension: ".mp4",
      });
      const { filePath: inputPath } = await media.resolveMedia(input.id);
      const inputUrl = `/media/${input.id}`;
      expect((await mediaApi.request(inputUrl)).status).toBe(404);

      const coverId = generateId();
      await db.insert(mediaFileTable).values({
        id: coverId,
        kind: "cover",
        storageKey: `${coverId}.png`,
        originalName: "cover.png",
        contentType: "image/png",
        sizeBytes: 1,
      });
      const anime = await catalog.createAnime({
        title: "Encode test",
        language: "JPY",
      });
      const season = await catalog.createSeason({
        animeId: anime.id,
        seasonNumber: 1,
        displayTitle: null,
        description: "Test",
        coverMediaId: coverId,
      });
      const episode = await catalog.createEpisode({
        seasonId: season.id,
        episodeNumber: 1,
        title: null,
        videoMediaId: input.id,
        videoLabel: "nyaa.si original",
      });
      const episodeParams = { episodeId: episode.id };
      const firstByte = await mediaApi.request(inputUrl, {
        headers: { range: "bytes=0-0" },
      });
      expect(firstByte.status).toBe(206);
      expect(firstByte.headers.get("content-range")).toBe(
        `bytes 0-0/${input.sizeBytes}`,
      );
      expect(await firstByte.arrayBuffer()).toHaveProperty("byteLength", 1);
      expect(
        (await mediaApi.request(inputUrl, { method: "HEAD" })).status,
      ).toBe(200);
      const [original] = (await catalog.getEpisode(episodeParams)).videos;
      if (!original) throw new Error("Missing uploaded video");
      const params = { ...episodeParams, videoId: original.id };
      const waiting = await worker.enqueue(params, "720p");
      await worker.cancelJob(waiting.id);
      await worker.cancelJob(waiting.id);
      expect(await worker.listJobs()).toEqual([]);

      const slowFfmpeg = resolve(root, "slow-ffmpeg");
      await fs.writeFile(
        slowFfmpeg,
        '#!/bin/sh\nfor output do :; done\n: > "$output"\nexec sleep 30\n',
        { mode: 0o700 },
      );
      const slowWorker = new VideoEncodeService(
        db,
        new Config({ mediaRoot: root, ffmpegPath: slowFfmpeg }),
        catalog,
        media,
      );
      const active = await slowWorker.enqueue(params, "720p");
      const tick = slowWorker.tick();
      try {
        let stagedFiles: string[] = [];
        for (let attempt = 0; attempt < 100; attempt++) {
          stagedFiles = await fs.readdir(media.uploadStagingDir);
          if (stagedFiles.some((file) => file.endsWith(".encode.mp4"))) break;
          await Bun.sleep(20);
        }
        expect(stagedFiles).toContainEqual(expect.stringMatching(/\.encode\.mp4$/));
        await slowWorker.cancelJob(active.id);
        await tick;
        expect(await slowWorker.listJobs()).toEqual([]);
        expect(await fs.readdir(media.uploadStagingDir)).toEqual([]);
        expect((await catalog.getEpisode(episodeParams)).videos).toEqual([
          original,
        ]);
      } finally {
        await slowWorker.deinit();
      }

      const queued = await worker.enqueue(params, "720p");
      expect(await worker.enqueue(params, "720p")).toMatchObject({
        id: queued.id,
        status: "queued",
      });
      await expect(
        catalog.removeEpisodeVideo(params, {
          confirmLastForEpisode: true,
          confirmLastForLanguage: true,
        }),
      ).rejects.toThrow("Wait for the encode job");

      await worker.tick();
      const completed = await worker.enqueue(params, "720p");
      expect(completed).toMatchObject({
        id: queued.id,
        status: "completed",
        error: null,
      });
      await expect(worker.cancelJob(completed.id)).rejects.toThrow(
        "This encode is no longer queued or encoding.",
      );
      const { videos } = await catalog.getEpisode(episodeParams);
      expect(videos).toHaveLength(2);
      const output = videos.find(({ id }) => id === completed.outputVideoId);
      if (!output) throw new Error("Missing encode output");
      expect(output).toMatchObject({ audioLanguage: "JPY", label: "720p" });
      expect(output.sizeBytes).toBeGreaterThan(0);
      expect(await worker.listJobs()).toMatchObject([
        {
          id: completed.id,
          episodeId: episode.id,
          episodeTitle: "Episode 1",
          animeTitle: "Encode test",
          inputFilename: "episode.mp4",
          outputVideoId: output.id,
          status: "completed",
        },
      ]);
      const { filePath: outputPath } = await media.resolveMedia(
        output.mediaFileId,
      );
      const probe = Bun.spawnSync([
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "stream=codec_name,height",
        "-of",
        "json",
        outputPath,
      ]);
      expect(probe.exitCode).toBe(0);
      expect(JSON.parse(probe.stdout.toString()).streams).toEqual([
        expect.objectContaining({ codec_name: "h264", height: 64 }),
        expect.objectContaining({ codec_name: "aac" }),
      ]);

      expect(
        await catalog.removeEpisodeVideo(params, {
          confirmLastForEpisode: false,
          confirmLastForLanguage: false,
        }),
      ).toBe(true);
      await worker.tick();
      await expect(fs.stat(inputPath)).rejects.toMatchObject({
        code: "ENOENT",
      });
      expect((await catalog.getEpisode(episodeParams)).episode.videoUrl).toBe(
        output.url,
      );
      expect(await worker.listJobs()).toMatchObject([
        {
          id: completed.id,
          inputFilename: null,
          outputVideoId: output.id,
          status: "completed",
        },
      ]);

      const outputParams = { ...episodeParams, videoId: output.id };
      await expect(
        catalog.removeEpisodeVideo(outputParams, {
          confirmLastForEpisode: false,
          confirmLastForLanguage: false,
        }),
      ).rejects.toThrow("Confirm removal of the last video");
      await catalog.removeEpisodeVideo(outputParams, {
        confirmLastForEpisode: true,
        confirmLastForLanguage: true,
      });
      expect(await catalog.getEpisode(episodeParams)).toMatchObject({
        episode: { videoUrl: null },
        videos: [],
      });
      await worker.tick();
      await expect(fs.stat(outputPath)).rejects.toMatchObject({
        code: "ENOENT",
      });
    } finally {
      await defaultWorker.init();
      await fs.rm(root, { recursive: true, force: true });
      await ctx.dispose();
    }
  },
  20_000,
);
