import {
  type SkipRange,
  skipRangeLabel,
  type SubtitleTrack,
} from "@anime-site/common";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";

const AUTO_SKIP_KEY = "anime-site:auto-skip-opening-ending";

type VideoPlayerProps = {
  videoUrl: string;
  subtitles: SubtitleTrack[];
  skipRanges: SkipRange[];
  audioControl?: ReactNode;
  audioNotice?: string;
  onPlaybackStart?: () => void;
  onDuration?: (durationSeconds: number) => void;
};

export function VideoPlayer({
  videoUrl,
  subtitles,
  skipRanges,
  audioControl,
  audioNotice,
  onPlaybackStart,
  onDuration,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [selectedTrackId, setSelectedTrackId] = useState("off");
  const [autoSkip, setAutoSkip] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const hasSettings =
    Boolean(audioControl) || subtitles.length > 0 || skipRanges.length > 0;

  useEffect(() => {
    setCurrentTime(0);
    setVideoFailed(false);
  }, [videoUrl]);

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
    <div className="rounded-xl border border-line bg-surface">
      <video
        key={videoUrl}
        ref={videoRef}
        controls
        playsInline
        preload="metadata"
        className={`block aspect-video w-full bg-black ${hasSettings || videoFailed ? "rounded-t-xl" : "rounded-xl"}`}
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
        <Alert variant="danger" role="alert" className="m-3">
          The video couldn’t play. Refresh the page to retry.
        </Alert>
      )}

      {hasSettings && (
        <div className="space-y-3 border-t border-line p-3 sm:p-4">
          {activeRange && !autoSkip && (
            <div className="flex justify-end border-b border-line pb-3">
              <Button size="sm" onClick={skipActiveRange}>
                Skip {skipRangeLabel(activeRange.kind).toLowerCase()}
                <span className="font-mono font-normal">
                  {Math.ceil(activeRange.endSeconds - currentTime)}s
                </span>
              </Button>
            </div>
          )}
          <div
            role="group"
            aria-label="Playback settings"
            className="flex flex-wrap items-end gap-3 sm:gap-4"
          >
            {audioControl && (
              <div className="min-w-0 flex-[1_1_9rem]">{audioControl}</div>
            )}
            {subtitles.length > 0 && (
              <label className="grid min-w-0 flex-[1_1_9rem] gap-1.5">
                <span className="text-xs font-medium text-muted">Subtitles</span>
                <Select
                  value={selectedTrackId}
                  onChange={(event) => setSelectedTrackId(event.target.value)}
                >
                  <option value="off">Off</option>
                  {subtitles.map((track) => (
                    <option key={track.id} value={track.id}>
                      {track.label}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {skipRanges.length > 0 && (
              <div className="grid flex-[1_1_12rem] gap-1.5">
                <span className="text-xs font-medium text-muted">Auto-skip</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSkip}
                  aria-label="Auto-skip opening and ending"
                  onClick={toggleAutoSkip}
                  className="flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-md border border-control bg-background px-3 text-left text-sm hover:border-primary"
                >
                  Opening &amp; ending
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition-colors ${
                      autoSkip
                        ? "justify-end border-primary bg-primary"
                        : "border-control bg-raised"
                    }`}
                  >
                    <span
                      className={`size-3.5 rounded-full ${autoSkip ? "bg-on-primary" : "bg-muted"}`}
                    />
                  </span>
                </button>
              </div>
            )}
          </div>
          {audioNotice && (
            <p role="status" className="text-xs text-muted">
              {audioNotice}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
