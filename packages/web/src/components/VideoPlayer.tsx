import {
  type SkipRange,
  skipRangeLabel,
  type SubtitleTrack,
} from "@anime-site/common";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Inputs";

const AUTO_SKIP_KEY = "anime-site:auto-skip-opening-ending";

type VideoPlayerProps = {
  videoUrl: string;
  subtitles: SubtitleTrack[];
  skipRanges: SkipRange[];
  onPlaybackStart: () => void;
  onDuration?: (durationSeconds: number) => void;
};

export function VideoPlayer({
  videoUrl,
  subtitles,
  skipRanges,
  onPlaybackStart,
  onDuration,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [selectedTrackId, setSelectedTrackId] = useState("off");
  const [autoSkip, setAutoSkip] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  useEffect(() => {
    try {
      setAutoSkip(window.localStorage.getItem(AUTO_SKIP_KEY) === "1");
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  const applySubtitleSelection = (video: HTMLVideoElement) => {
    const tracks = video.textTracks;
    for (let index = 0; index < tracks.length; index += 1) {
      const subtitle = subtitles[index];
      tracks[index]!.mode =
        selectedTrackId !== "off" && subtitle?.id === selectedTrackId
          ? "showing"
          : "disabled";
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    if (video) applySubtitleSelection(video);
  });

  const activeRange =
    skipRanges.find(
      (range) =>
        currentTime >= range.startSeconds && currentTime < range.endSeconds,
    ) ?? null;

  useEffect(() => {
    if (!autoSkip || !activeRange) return;
    const video = videoRef.current;
    if (!video) return;
    if (video.currentTime < activeRange.endSeconds) {
      video.currentTime = activeRange.endSeconds;
    }
  }, [autoSkip, activeRange]);

  const toggleAutoSkip = () => {
    const next = !autoSkip;
    setAutoSkip(next);
    try {
      window.localStorage.setItem(AUTO_SKIP_KEY, next ? "1" : "0");
    } catch {
      // Ignore storage access errors.
    }
  };

  const skipActiveRange = () => {
    const video = videoRef.current;
    if (!video || !activeRange) return;
    video.currentTime = activeRange.endSeconds;
  };

  return (
    <div className="space-y-3">
      <video
        ref={videoRef}
        controls
        preload="metadata"
        className="aspect-video w-full rounded-xl border border-line bg-black"
        src={videoUrl}
        onPlay={onPlaybackStart}
        onTimeUpdate={(event) => {
          const time = event.currentTarget.currentTime;
          setCurrentTime(time);
        }}
        onLoadedMetadata={(event) => {
          const duration = event.currentTarget.duration;
          if (Number.isFinite(duration)) onDuration?.(duration);
          applySubtitleSelection(event.currentTarget);
        }}
      >
        {subtitles.map((track) => (
          <track
            key={track.id}
            kind="subtitles"
            src={track.url}
            srcLang={track.languageTag}
            label={track.label}
          />
        ))}
      </video>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span className="font-medium">Subtitles</span>
          <select
            aria-label="Subtitle language"
            value={selectedTrackId}
            onChange={(event) => setSelectedTrackId(event.target.value)}
            className="min-h-9 rounded-md border border-control bg-background px-2 py-1 text-sm text-foreground"
          >
            <option value="off">Off</option>
            {subtitles.map((track) => (
              <option key={track.id} value={track.id}>
                {track.label} ({track.languageTag})
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={autoSkip} onChange={toggleAutoSkip} />
          Auto-skip opening and ending
        </label>

        {activeRange && (
          <Button size="sm" onClick={skipActiveRange}>
            Skip {skipRangeLabel(activeRange.kind).toLowerCase()} (
            {Math.max(0, Math.ceil(activeRange.endSeconds - currentTime))}s)
          </Button>
        )}
      </div>

      {skipRanges.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {skipRanges.map((range) => (
            <Badge key={range.id} variant="accent">
              {skipRangeLabel(range.kind)}: {range.startSeconds.toFixed(1)}s–
              {range.endSeconds.toFixed(1)}s
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}