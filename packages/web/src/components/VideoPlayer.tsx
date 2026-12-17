import {
  type SkipRange,
  skipRangeLabel,
  type SubtitleTrack,
} from "@anime-site/common";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Inputs";

const AUTO_SKIP_KEY = "anime-site:auto-skip-opening-ending";

type VideoPlayerProps = {
  videoUrl: string;
  subtitles: SubtitleTrack[];
  skipRanges: SkipRange[];
  onPlaybackStart?: () => void;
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
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    try {
      setAutoSkip(window.localStorage.getItem(AUTO_SKIP_KEY) === "1");
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  const applySubtitleSelection = (video: HTMLVideoElement) => {
    for (const track of video.querySelectorAll("track")) {
      track.track.mode =
        track.dataset.trackId === selectedTrackId ? "showing" : "disabled";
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
  }, [autoSkip, activeRange, currentTime]);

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
        playsInline
        preload="metadata"
        className="aspect-video w-full rounded-xl border border-line bg-black"
        src={videoUrl}
        onPlaying={onPlaybackStart}
        onError={() => setVideoFailed(true)}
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
            data-track-id={track.id}
            kind="subtitles"
            src={track.url}
            srcLang={track.languageTag}
            label={track.label}
          />
        ))}
      </video>

      {videoFailed && (
        <Alert variant="danger" role="alert">
          The video couldn’t play. Refresh the page to retry.
        </Alert>
      )}

      {(subtitles.length > 0 || skipRanges.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-line bg-surface px-4 py-3">
          {subtitles.length > 0 && (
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
                    {track.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {skipRanges.length > 0 && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={autoSkip} onChange={toggleAutoSkip} />
              Auto-skip opening and ending
            </label>
          )}

          {activeRange && !autoSkip && (
            <Button size="sm" onClick={skipActiveRange}>
              Skip {skipRangeLabel(activeRange.kind).toLowerCase()} (
              {Math.max(0, Math.ceil(activeRange.endSeconds - currentTime))}s)
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
