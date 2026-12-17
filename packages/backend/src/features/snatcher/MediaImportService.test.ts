import { expect, test } from "bun:test";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, resolve } from "node:path";
import { generateId, type MediaKind } from "@anime-site/common";
import type { MediaFile } from "@anime-site/common";
import type { MediaService } from "@/features/media/MediaService";
import { Config } from "@/shared/Config";
import { MediaImportService } from "./MediaImportService";

const hasFfmpeg = Boolean(Bun.which("ffmpeg") && Bun.which("ffprobe"));

test.skipIf(!hasFfmpeg)(
  "converts snatched video and extracts embedded subtitles",
  async () => {
    const root = await fs.mkdtemp(resolve(tmpdir(), "media-import-"));
    const uploads = resolve(root, "uploads");
    await fs.mkdir(uploads, { recursive: true });
    const baseVideo = resolve(root, "base.mkv");
    const subtitleFile = resolve(root, "eng.srt");
    const source = resolve(root, "Show - 01.mkv");
    try {
      await fs.writeFile(
        subtitleFile,
        "1\n00:00:00,000 --> 00:00:00,400\nHello\n",
      );
      await runFfmpeg([
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=black:s=64x64:d=0.5",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=0.5",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-shortest",
        baseVideo,
      ]);
      await runFfmpeg([
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        baseVideo,
        "-i",
        subtitleFile,
        "-map",
        "0",
        "-map",
        "1",
        "-c",
        "copy",
        "-c:s",
        "srt",
        "-metadata:s:s:0",
        "language=eng",
        source,
      ]);
      const registered: Array<{
        kind: MediaKind;
        originalName: string;
        stagedPath: string;
      }> = [];
      const fakeMediaService = {
        uploadStagingDir: uploads,
        registerGeneratedFile: async (
          stagedPath: string,
          input: {
            kind: MediaKind;
            originalName: string;
            contentType: string;
            extension: string;
          },
        ): Promise<MediaFile> => {
          const info = await fs.stat(stagedPath);
          registered.push({
            kind: input.kind,
            originalName: input.originalName,
            stagedPath,
          });
          return {
            id: generateId(),
            kind: input.kind,
            originalName: input.originalName,
            contentType: input.contentType,
            sizeBytes: info.size,
            url: `/api/media/test`,
            createdAt: new Date(),
          };
        },
      } as unknown as MediaService;
      const service = new MediaImportService(new Config({}), fakeMediaService);
      const video = await service.convertAndStoreVideo(source, "Show - 01.mkv");
      expect(video.kind).toBe("video");
      expect(video.originalName).toBe("Show - 01.mp4");
      expect(registered[0]?.kind).toBe("video");
      expect(basename(registered[0]!.stagedPath)).toEndWith(".mp4");

      const subtitles = await service.extractSubtitles(source, "Show - 01.mkv");
      expect(subtitles).toHaveLength(1);
      expect(subtitles[0]?.languageTag).toBe("eng");
      expect(subtitles[0]?.label).toBe("ENG");
      expect(subtitles[0]?.media.kind).toBe("subtitle");
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  },
);

async function runFfmpeg(args: string[]): Promise<void> {
  const child = Bun.spawn(["ffmpeg", ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stderr, code] = await Promise.all([
    new Response(child.stderr as ReadableStream).text(),
    child.exited,
  ]);
  if (code !== 0) {
    throw new Error(`ffmpeg failed: ${stderr}`);
  }
}
