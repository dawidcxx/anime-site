import * as fs from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import { generateId, type MediaFile } from "@anime-site/common";
import { inject, injectable } from "@needle-di/core";
import { Logger } from "@/lib/Logger";
import { MediaService } from "@/features/media/MediaService";
import { Config } from "@/shared/Config";

type ProbeStream = {
  index?: number;
  codec_type?: string;
  codec_name?: string;
  tags?: Record<string, string | undefined>;
};

type ProbeResult = {
  streams?: ProbeStream[];
};

export type ExtractedSubtitle = {
  media: MediaFile;
  languageTag: string;
  label: string;
};

@injectable()
export class MediaImportService {
  constructor(
    private readonly config: Config = inject(Config),
    private readonly mediaService: MediaService = inject(MediaService),
  ) {}

  async convertAndStoreVideo(
    sourcePath: string,
    originalName: string,
  ): Promise<MediaFile> {
    const probe = await this.probe(sourcePath);
    const video = probe.streams?.find(
      (stream) => stream.codec_type === "video",
    );
    if (!video) throw new Error("The source file contains no video stream");
    const hasAudio = Boolean(
      probe.streams?.some((stream) => stream.codec_type === "audio"),
    );
    const stagedPath = await this.stagingPath(".mp4");
    const videoCodecArgs =
      video.codec_name === "h264"
        ? ["-c:v", "copy"]
        : ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23"];
    const audioCodecArgs = hasAudio
      ? ["-c:a", "copy"]
      : ["-an"];
    try {
      const audioStream = probe.streams?.find(
        (stream) => stream.codec_type === "audio",
      );
      const effectiveAudioArgs =
        hasAudio && audioStream?.codec_name !== "aac"
          ? ["-c:a", "aac", "-b:a", "192k"]
          : audioCodecArgs;
      await this.runCommand(
        [
          this.config.ffmpegPath,
          "-y",
          "-hide_banner",
          "-loglevel",
          "error",
          "-i",
          sourcePath,
          "-map",
          "0:v:0",
          ...(hasAudio ? ["-map", "0:a:0"] : []),
          ...videoCodecArgs,
          ...effectiveAudioArgs,
          "-sn",
          "-movflags",
          "+faststart",
          "-f",
          "mp4",
          stagedPath,
        ],
        "Video conversion failed",
      );
      const stem = basename(originalName, extname(originalName));
      return await this.mediaService.registerGeneratedFile(stagedPath, {
        kind: "video",
        originalName: `${stem}.mp4`,
        contentType: "video/mp4",
        extension: ".mp4",
      });
    } catch (error) {
      await fs.rm(stagedPath, { force: true });
      throw error;
    }
  }

  async extractSubtitles(
    sourcePath: string,
    originalName: string,
  ): Promise<ExtractedSubtitle[]> {
    const probe = await this.probe(sourcePath);
    const subtitleStreams = (probe.streams ?? []).filter(
      (stream) => stream.codec_type === "subtitle",
    );
    const textCodecs = new Set([
      "subrip",
      "srt",
      "ass",
      "ssa",
      "webvtt",
      "mov_text",
      "text",
    ]);
    const outputs: ExtractedSubtitle[] = [];
    for (let subtitleIndex = 0; subtitleIndex < subtitleStreams.length; subtitleIndex += 1) {
      const stream = subtitleStreams[subtitleIndex];
      if (!stream || !stream.codec_name || !textCodecs.has(stream.codec_name)) {
        continue;
      }
      const stagedPath = await this.stagingPath(".vtt");
      try {
        await this.runCommand(
          [
            this.config.ffmpegPath,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            sourcePath,
            "-map",
            `0:s:${subtitleIndex}`,
            "-f",
            "webvtt",
            stagedPath,
          ],
          "Subtitle extraction failed",
        );
        const stat = await fs.stat(stagedPath);
        if (!stat.isFile() || stat.size <= 0) {
          await fs.rm(stagedPath, { force: true });
          continue;
        }
        const languageTag =
          stream.tags?.language?.trim() ||
          stream.tags?.LANGUAGE?.trim() ||
          "und";
        const streamTitle =
          stream.tags?.title?.trim() || stream.tags?.TITLE?.trim();
        const label =
          streamTitle ||
          (languageTag !== "und"
            ? languageTag.toUpperCase()
            : subtitleStreams.length > 1
              ? `Subtitle ${subtitleIndex + 1}`
              : "Subtitle");
        const stem = basename(originalName, extname(originalName));
        const media = await this.mediaService.registerGeneratedFile(
          stagedPath,
          {
            kind: "subtitle",
            originalName: `${stem}.${languageTag}.vtt`,
            contentType: "text/vtt",
            extension: ".vtt",
          },
        );
        outputs.push({ media, languageTag, label });
      } catch (error) {
        await fs.rm(stagedPath, { force: true });
        logger.warn("Failed to extract subtitle track", {
          sourcePath,
          subtitleIndex,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return outputs;
  }

  private async probe(sourcePath: string): Promise<ProbeResult> {
    const result = await this.runCommand(
      [
        this.config.ffprobePath,
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_streams",
        sourcePath,
      ],
      "Failed to probe source media",
    );
    try {
      return JSON.parse(result.stdout) as ProbeResult;
    } catch {
      throw new Error("ffprobe returned invalid metadata");
    }
  }

  private async stagingPath(extension: string): Promise<string> {
    await fs.mkdir(this.mediaService.uploadStagingDir, { recursive: true });
    return resolve(
      this.mediaService.uploadStagingDir,
      `${generateId()}${extension}`,
    );
  }

  private async runCommand(
    args: string[],
    failureLabel: string,
  ): Promise<{ stdout: string; stderr: string }> {
    let child: ReturnType<typeof Bun.spawn>;
    try {
      child = Bun.spawn(args, { stdout: "pipe", stderr: "pipe" });
    } catch (error) {
      throw new Error(
        `${failureLabel}: unable to start ${args[0] ?? "command"}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
    const [stdout, stderr, code] = await Promise.all([
      new Response(child.stdout as ReadableStream).text(),
      new Response(child.stderr as ReadableStream).text(),
      child.exited,
    ]);
    if (code !== 0) {
      const detail = stderr.trim().split("\n").at(-1) ?? "";
      throw new Error(
        detail ? `${failureLabel}: ${detail}` : `${failureLabel} (exit ${code})`,
      );
    }
    return { stdout, stderr };
  }
}

const logger = Logger.for(MediaImportService);
