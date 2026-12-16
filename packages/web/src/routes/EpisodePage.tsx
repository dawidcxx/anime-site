import {
  type SkipRangeInput,
  skipRangeLabel,
  uuidFromString,
  validateSkipRanges,
} from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { CommentsSection } from "@/components/CommentsSection";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Inputs";
import { VideoPlayer } from "@/components/VideoPlayer";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi, membersApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";
import { uploadFile } from "@/lib/upload";

export function EpisodePage({ episodeId }: { episodeId: string }) {
  const parsedId = tryUuid(episodeId);
  const { data, error, isLoading, reload } = useLoading(
    `episode:${episodeId}`,
    async () => {
      if (!parsedId) throw new Error("Invalid episode link");
      return catalogApi.getEpisode({ params: { episodeId: parsedId } });
    },
  );
  const { data: me } = useLoading("me", () => membersApi.me());
  const playRecordedRef = useRef(false);
  const [durationSeconds, setDurationSeconds] = useState<number | undefined>();

  useEffect(() => {
    playRecordedRef.current = false;
  }, [episodeId]);

  const recordPlaybackStart = () => {
    if (!parsedId || playRecordedRef.current) return;
    playRecordedRef.current = true;
    membersApi.recordWatch({ params: { episodeId: parsedId } }).catch(() => {
      playRecordedRef.current = false;
    });
  };

  return (
    <main className="mx-auto w-full min-w-0 max-w-4xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
      {data ? (
        <Link
          to="/seasons/$seasonId"
          params={{ seasonId: data.season.id }}
          className="text-sm text-muted hover:text-foreground"
        >
          ← {data.anime.title} · Season {data.season.seasonNumber}
        </Link>
      ) : (
        <Link to="/" className="text-sm text-muted hover:text-foreground">
          ← Back to catalog
        </Link>
      )}

      {error && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(error, "Failed to load the episode")}
        </Alert>
      )}
      {isLoading && <p className="mt-5 text-sm text-muted">Loading episode…</p>}

      {data && parsedId && (
        <>
          <div className="mt-5 mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold">
                  {data.episode.title ??
                    `Episode ${data.episode.episodeNumber}`}
                </h1>
                {data.episode.title && (
                  <Badge variant="accent">
                    Episode {data.episode.episodeNumber}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <VideoPlayer
            key={data.episode.id}
            videoUrl={data.episode.videoUrl}
            subtitles={data.subtitles}
            skipRanges={data.skipRanges}
            onPlaybackStart={recordPlaybackStart}
            onDuration={setDurationSeconds}
          />

          <p className="mt-3 text-xs text-muted">
            Your recent watches are visible to other signed-in members.
          </p>

          <CommentsSection key={parsedId} episodeId={parsedId} />

          {me?.isUploader && (
            <UploaderEpisodeTools
              key={parsedId}
              episodeId={parsedId}
              durationSeconds={durationSeconds}
              initialSkipRanges={data.skipRanges}
              onUpdated={reload}
            />
          )}
        </>
      )}
    </main>
  );
}

function UploaderEpisodeTools({
  episodeId,
  durationSeconds,
  initialSkipRanges,
  onUpdated,
}: {
  episodeId: ReturnType<typeof uuidFromString>;
  durationSeconds: number | undefined;
  initialSkipRanges: {
    kind: "opening" | "ending";
    startSeconds: number;
    endSeconds: number;
  }[];
  onUpdated: () => Promise<unknown> | void;
}) {
  const opening = initialSkipRanges.find((range) => range.kind === "opening");
  const ending = initialSkipRanges.find((range) => range.kind === "ending");
  const [openingStart, setOpeningStart] = useState(
    opening ? String(opening.startSeconds) : "",
  );
  const [openingEnd, setOpeningEnd] = useState(
    opening ? String(opening.endSeconds) : "",
  );
  const [endingStart, setEndingStart] = useState(
    ending ? String(ending.startSeconds) : "",
  );
  const [endingEnd, setEndingEnd] = useState(
    ending ? String(ending.endSeconds) : "",
  );
  const [languageTag, setLanguageTag] = useState("");
  const [label, setLabel] = useState("");
  const [subtitleFile, setSubtitleFile] = useState<File | null>(null);
  const subtitleInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const nextOpening = initialSkipRanges.find(
      (range) => range.kind === "opening",
    );
    const nextEnding = initialSkipRanges.find(
      (range) => range.kind === "ending",
    );
    setOpeningStart(nextOpening ? String(nextOpening.startSeconds) : "");
    setOpeningEnd(nextOpening ? String(nextOpening.endSeconds) : "");
    setEndingStart(nextEnding ? String(nextEnding.startSeconds) : "");
    setEndingEnd(nextEnding ? String(nextEnding.endSeconds) : "");
  }, [initialSkipRanges]);

  const onAddSubtitle = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setStatus(null);
    if (!languageTag.trim() || !label.trim() || !subtitleFile) {
      setError("Enter a language tag, label, and WebVTT file.");
      return;
    }
    try {
      setBusy(true);
      setStatus("Uploading subtitle track…");
      const uploaded = await uploadFile(subtitleFile, "subtitle");
      await catalogApi.addSubtitleTrack({
        params: { episodeId },
        body: {
          languageTag: languageTag.trim(),
          label: label.trim(),
          mediaId: uuidFromString(uploaded.mediaId),
        },
      });
      setLanguageTag("");
      setLabel("");
      setSubtitleFile(null);
      if (subtitleInput.current) subtitleInput.current.value = "";
      setStatus("Subtitle track added.");
      await onUpdated();
    } catch (err) {
      setError(toErrorMessage(err, "Failed to add subtitle track"));
      setStatus(null);
    } finally {
      setBusy(false);
    }
  };

  const onSaveSkipRanges = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setStatus(null);
    try {
      const ranges: SkipRangeInput[] = [];
      const openingRange = parseRange("opening", openingStart, openingEnd);
      if (openingRange) ranges.push(openingRange);
      const endingRange = parseRange("ending", endingStart, endingEnd);
      if (endingRange) ranges.push(endingRange);
      const validation = validateSkipRanges(ranges, durationSeconds);
      if (validation) throw new Error(validation);

      setBusy(true);
      setStatus("Saving skip ranges…");
      await catalogApi.setSkipRanges({
        params: { episodeId },
        body: {
          ranges,
          ...(durationSeconds !== undefined ? { durationSeconds } : {}),
        },
      });
      setStatus("Skip ranges saved.");
      await onUpdated();
    } catch (err) {
      setError(toErrorMessage(err, "Failed to save skip ranges"));
      setStatus(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="mt-8 rounded-2xl border border-line bg-surface">
      <summary className="cursor-pointer p-5 font-semibold">
        Manage episode
      </summary>
      <div className="px-5 pb-5">
        {error && (
          <Alert variant="danger" className="mt-3" role="alert">
            {error}
          </Alert>
        )}
        {status && (
          <Alert variant="info" className="mt-3">
            {status}
          </Alert>
        )}

        <div className="mt-5 grid gap-8 md:grid-cols-2">
          <form className="space-y-3" onSubmit={onAddSubtitle}>
            <h3 className="font-medium">Add subtitle track</h3>
            <p className="text-xs text-muted">Upload a WebVTT (.vtt) file.</p>
            <div className="grid gap-2">
              <label
                htmlFor="subtitle-language"
                className="text-sm font-medium"
              >
                Language tag
              </label>
              <Input
                id="subtitle-language"
                value={languageTag}
                onChange={(event) => setLanguageTag(event.target.value)}
                placeholder="en"
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="subtitle-label" className="text-sm font-medium">
                Display label
              </label>
              <Input
                id="subtitle-label"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="English"
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="subtitle-file" className="text-sm font-medium">
                WebVTT file
              </label>
              <Input
                id="subtitle-file"
                ref={subtitleInput}
                type="file"
                accept=".vtt,text/vtt"
                onChange={(event) =>
                  setSubtitleFile(event.target.files?.[0] ?? null)
                }
              />
            </div>
            <Button type="submit" size="sm" disabled={busy}>
              Add subtitle track
            </Button>
          </form>

          <form className="space-y-3" onSubmit={onSaveSkipRanges}>
            <h3 className="font-medium">Skip ranges</h3>
            <p className="text-xs text-muted">
              Times in seconds. Leave both fields blank to remove a range.
            </p>
            {(["opening", "ending"] as const).map((kind) => {
              const isOpening = kind === "opening";
              const start = isOpening ? openingStart : endingStart;
              const end = isOpening ? openingEnd : endingEnd;
              const setStart = isOpening ? setOpeningStart : setEndingStart;
              const setEnd = isOpening ? setOpeningEnd : setEndingEnd;
              return (
                <fieldset key={kind} className="grid gap-2">
                  <legend className="text-sm font-medium">
                    {skipRangeLabel(kind)}
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      aria-label={`${skipRangeLabel(kind)} start seconds`}
                      type="number"
                      min={0}
                      step="0.1"
                      value={start}
                      onChange={(event) => setStart(event.target.value)}
                      placeholder="Start"
                    />
                    <Input
                      aria-label={`${skipRangeLabel(kind)} end seconds`}
                      type="number"
                      min={0}
                      step="0.1"
                      value={end}
                      onChange={(event) => setEnd(event.target.value)}
                      placeholder="End"
                    />
                  </div>
                </fieldset>
              );
            })}
            <Button type="submit" size="sm" disabled={busy}>
              Save skip ranges
            </Button>
          </form>
        </div>
      </div>
    </details>
  );
}

export function parseRange(
  kind: "opening" | "ending",
  startText: string,
  endText: string,
): SkipRangeInput | null {
  const startTrim = startText.trim();
  const endTrim = endText.trim();
  if (!startTrim && !endTrim) return null;
  if (!startTrim || !endTrim) {
    throw new Error(`${skipRangeLabel(kind)} needs both start and end times.`);
  }
  const startSeconds = Number(startTrim);
  const endSeconds = Number(endTrim);
  if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds)) {
    throw new Error(`${skipRangeLabel(kind)} times must be numbers.`);
  }
  return { kind, startSeconds, endSeconds };
}

function tryUuid(value: string) {
  try {
    return uuidFromString(value);
  } catch {
    return null;
  }
}