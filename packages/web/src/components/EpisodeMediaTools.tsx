import {
  type SkipRangeInput,
  skipRangeLabel,
  uuidFromString,
  validateSkipRanges,
} from "@anime-site/common";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Inputs";
import { catalogApi } from "@/lib/apis";
import { parseSkipRange, toErrorMessage } from "@/lib/media";
import { uploadFile } from "@/lib/upload";

export function EpisodeMediaTools({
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
      const openingRange = parseSkipRange("opening", openingStart, openingEnd);
      if (openingRange) ranges.push(openingRange);
      const endingRange = parseSkipRange("ending", endingStart, endingEnd);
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
    <section className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="font-semibold">Subtitles and skip times</h2>
      <div>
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
    </section>
  );
}
