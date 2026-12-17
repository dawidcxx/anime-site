import {
  type AnimeLanguage,
  type SkipRangeInput,
  skipRangeLabel,
  type Uuid,
  uuidFromString,
  validateSkipRanges,
} from "@anime-site/common";
import { Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { mutate } from "swr";
import { AudioLanguageSelect } from "@/components/AnimeLanguageSelect";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Inputs";
import { Select } from "@/components/ui/Select";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi } from "@/lib/apis";
import { parseSkipRange, readMediaDuration, toErrorMessage } from "@/lib/media";
import { uploadFile } from "@/lib/upload";

type SubtitleRow = {
  id: number;
  languageTag: string;
  label: string;
  file: File | null;
};

export function UploadPage({ initialSeasonId }: { initialSeasonId?: string }) {
  const navigate = useNavigate();
  const {
    data: catalog,
    error: catalogError,
    isLoading: catalogLoading,
  } = useLoading("catalog", () => catalogApi.list());
  const [animeChoice, setAnimeChoice] = useState<string>();
  const [seasonChoice, setSeasonChoice] = useState(initialSeasonId ?? "");
  const [audioLanguage, setAudioLanguage] = useState<AnimeLanguage | null>(
    null,
  );
  const [episodeNumber, setEpisodeNumber] = useState("1");
  const [episodeTitle, setEpisodeTitle] = useState("");
  const [videoLabel, setVideoLabel] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const uploadedVideoId = useRef<Uuid | null>(null);
  const [subtitleRows, setSubtitleRows] = useState<SubtitleRow[]>([]);
  const nextSubtitleId = useRef(1);
  const [openingStart, setOpeningStart] = useState("");
  const [openingEnd, setOpeningEnd] = useState("");
  const [endingStart, setEndingStart] = useState("");
  const [endingEnd, setEndingEnd] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [publishedEpisodeId, setPublishedEpisodeId] = useState<string | null>(
    null,
  );

  const animeList =
    catalog?.anime.filter((anime) => anime.seasons.length > 0) ?? [];
  const selectedAnime = animeList.find((anime) =>
    animeChoice === undefined
      ? anime.seasons.some((season) => season.id === initialSeasonId)
      : anime.id === animeChoice,
  );
  const selectedSeason = selectedAnime?.seasons.find(
    (season) => season.id === seasonChoice,
  );

  const onAnimeChange = (value: string) => {
    setAnimeChoice(value);
    const anime = animeList.find((entry) => entry.id === value);
    setSeasonChoice(anime?.seasons.length === 1 ? anime.seasons[0].id : "");
  };

  const addSubtitleRow = () => {
    const id = nextSubtitleId.current;
    nextSubtitleId.current += 1;
    setSubtitleRows((rows) => [
      ...rows,
      { id, languageTag: "", label: "", file: null },
    ]);
  };

  const updateSubtitleRow = (id: number, patch: Partial<SubtitleRow>) => {
    setSubtitleRows((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  };

  const removeSubtitleRow = (id: number) => {
    setSubtitleRows((rows) => rows.filter((row) => row.id !== id));
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting || publishedEpisodeId) return;
    setError(null);
    setStatus(null);
    setProgress(null);
    if (!selectedSeason) {
      setError("Choose an existing anime and season.");
      return;
    }

    setSubmitting(true);
    let published = false;
    try {
      if (!videoFile) throw new Error("Choose an MP4 file for the episode.");
      const parsedEpisodeNumber = parsePositiveInt(
        episodeNumber,
        "episode number",
      );
      for (const row of subtitleRows) {
        if (!row.languageTag.trim() || !row.label.trim() || !row.file) {
          throw new Error(
            "Fill in the language, label, and WebVTT file for each subtitle track.",
          );
        }
      }

      const ranges: SkipRangeInput[] = [];
      const openingRange = parseSkipRange("opening", openingStart, openingEnd);
      if (openingRange) ranges.push(openingRange);
      const endingRange = parseSkipRange("ending", endingStart, endingEnd);
      if (endingRange) ranges.push(endingRange);

      setStatus("Checking episode details…");
      const durationSeconds = ranges.length
        ? await readMediaDuration(videoFile)
        : undefined;
      const rangeError = validateSkipRanges(ranges, durationSeconds);
      if (rangeError) throw new Error(rangeError);

      if (!uploadedVideoId.current) {
        setStatus("Uploading episode video…");
        setProgress(0);
        const uploaded = await uploadFile(videoFile, "video", (done, total) =>
          setProgress(Math.round((done / total) * 100)),
        );
        uploadedVideoId.current = uploaded.mediaId;
      }

      setStatus("Creating episode…");
      setProgress(null);
      const episode = await catalogApi.createEpisode({
        body: {
          seasonId: selectedSeason.id,
          episodeNumber: parsedEpisodeNumber,
          title: episodeTitle.trim() || null,
          audioLanguage,
          videoMediaId: uploadedVideoId.current,
          videoLabel: videoLabel.trim() || null,
        },
      });
      published = true;
      setPublishedEpisodeId(episode.id);
      void mutate(`season:${selectedSeason.id}`, undefined, {
        revalidate: true,
      });

      for (const row of subtitleRows) {
        setStatus(`Uploading subtitle ${row.label.trim()}…`);
        const subtitle = await uploadFile(row.file!, "subtitle");
        await catalogApi.addSubtitleTrack({
          params: { episodeId: episode.id },
          body: {
            languageTag: row.languageTag.trim(),
            label: row.label.trim(),
            mediaId: uuidFromString(subtitle.mediaId),
          },
        });
      }

      if (ranges.length > 0) {
        setStatus("Saving skip ranges…");
        await catalogApi.setSkipRanges({
          params: { episodeId: episode.id },
          body: {
            ranges,
            ...(durationSeconds !== undefined ? { durationSeconds } : {}),
          },
        });
      }

      setStatus("Episode added.");
      navigate({
        to: "/admin/episodes/$episodeId",
        params: { episodeId: episode.id },
      });
    } catch (err) {
      setError(
        published
          ? "The episode is available, but some subtitles or skip times couldn’t be saved."
          : toErrorMessage(err, "Failed to upload episode"),
      );
      setStatus(null);
    } finally {
      setSubmitting(false);
      setProgress(null);
    }
  };

  return (
    <main className="mx-auto w-full min-w-0 max-w-3xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
      <h1 className="text-3xl font-semibold">Upload episode</h1>
      <p className="mt-2 text-sm text-muted">
        Add an MP4 to an existing anime and season.
      </p>

      {catalogError && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(catalogError, "Failed to load the catalog")}
        </Alert>
      )}

      {catalogLoading && (
        <p className="mt-5 text-sm text-muted">Loading catalog…</p>
      )}
      {catalog && animeList.length === 0 && (
        <Alert className="mt-5">
          Add a season in the{" "}
          <Link to="/admin" className="underline">
            library manager
          </Link>{" "}
          before uploading an episode.
        </Alert>
      )}
      {animeList.length > 0 && (
        <form className="mt-6" onSubmit={onSubmit}>
          <fieldset
            disabled={submitting || publishedEpisodeId !== null}
            className="min-w-0 space-y-5"
          >
            <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
              <h2 className="text-lg font-semibold">Anime and season</h2>
              <div className="grid gap-2">
                <label htmlFor="anime-choice" className="text-sm font-medium">
                  Anime
                </label>
                <Select
                  id="anime-choice"
                  value={selectedAnime?.id ?? ""}
                  onChange={(event) => onAnimeChange(event.target.value)}
                  required
                >
                  <option value="">Choose an anime</option>
                  {animeList.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.title}
                    </option>
                  ))}
                </Select>
              </div>
              <label className="grid gap-2 text-sm font-medium">
                Season
                <Select
                  value={selectedSeason?.id ?? ""}
                  disabled={!selectedAnime}
                  required
                  onChange={(event) => setSeasonChoice(event.target.value)}
                >
                  <option value="">Choose a season</option>
                  {selectedAnime?.seasons.map((season) => (
                    <option key={season.id} value={season.id}>
                      Season {season.seasonNumber}
                      {season.displayTitle ? ` — ${season.displayTitle}` : ""}
                    </option>
                  ))}
                </Select>
              </label>
            </section>

            <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
              <h2 className="text-lg font-semibold">Episode details</h2>
              <label className="grid gap-2 text-sm font-medium">
                Episode video
                <Input
                  type="file"
                  accept="video/mp4,.mp4"
                  aria-describedby="episode-video-help"
                  onChange={(event) => {
                    setVideoFile(event.target.files?.[0] ?? null);
                    uploadedVideoId.current = null;
                  }}
                  required
                />
              </label>
              <p id="episode-video-help" className="text-xs text-muted">
                {videoFile
                  ? `${(videoFile.size / (1024 * 1024)).toFixed(2)} MB`
                  : "Choose a browser-compatible MP4 (H.264 recommended)."}
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <label
                    htmlFor="episode-number"
                    className="text-sm font-medium"
                  >
                    Episode number
                  </label>
                  <Input
                    id="episode-number"
                    type="number"
                    min={1}
                    step={1}
                    value={episodeNumber}
                    onChange={(event) => setEpisodeNumber(event.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <label
                    htmlFor="episode-title"
                    className="text-sm font-medium"
                  >
                    Episode title (optional)
                  </label>
                  <Input
                    id="episode-title"
                    value={episodeTitle}
                    onChange={(event) => setEpisodeTitle(event.target.value)}
                    placeholder="e.g. The Journey Begins"
                  />
                </div>
              </div>
              {selectedAnime && (
                <AudioLanguageSelect
                  value={audioLanguage}
                  seriesLanguage={selectedAnime.language}
                  onChange={setAudioLanguage}
                />
              )}
              <label className="grid gap-2 text-sm font-medium">
                Video label (optional)
                <Input
                  value={videoLabel}
                  onChange={(event) => setVideoLabel(event.target.value)}
                  placeholder="e.g. nyaa.si original or 720p"
                />
              </label>
            </section>

            <details className="rounded-2xl border border-line bg-surface">
              <summary className="cursor-pointer p-5 font-semibold">
                Subtitles and skip times{" "}
                <span className="ml-1 text-sm font-normal text-muted">
                  (optional)
                </span>
              </summary>
              <div className="space-y-5 px-5 pb-5">
                <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">Subtitles</h2>
                      <p className="text-xs text-muted">
                        Optional external WebVTT tracks.
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={addSubtitleRow}
                    >
                      Add subtitle track
                    </Button>
                  </div>
                  {subtitleRows.map((row) => (
                    <div
                      key={row.id}
                      className="grid min-w-0 gap-3 rounded-xl border border-line bg-background/40 p-4 sm:grid-cols-2"
                    >
                      <div className="grid gap-1">
                        <label
                          htmlFor={`subtitle-lang-${row.id}`}
                          className="text-xs font-medium"
                        >
                          Language tag
                        </label>
                        <Input
                          id={`subtitle-lang-${row.id}`}
                          value={row.languageTag}
                          onChange={(event) =>
                            updateSubtitleRow(row.id, {
                              languageTag: event.target.value,
                            })
                          }
                          placeholder="en"
                        />
                      </div>
                      <div className="grid gap-1">
                        <label
                          htmlFor={`subtitle-label-${row.id}`}
                          className="text-xs font-medium"
                        >
                          Label
                        </label>
                        <Input
                          id={`subtitle-label-${row.id}`}
                          value={row.label}
                          onChange={(event) =>
                            updateSubtitleRow(row.id, {
                              label: event.target.value,
                            })
                          }
                          placeholder="English"
                        />
                      </div>
                      <div className="grid min-w-0 gap-1">
                        <label
                          htmlFor={`subtitle-file-${row.id}`}
                          className="text-xs font-medium"
                        >
                          WebVTT file
                        </label>
                        <Input
                          id={`subtitle-file-${row.id}`}
                          type="file"
                          accept=".vtt,text/vtt"
                          onChange={(event) =>
                            updateSubtitleRow(row.id, {
                              file: event.target.files?.[0] ?? null,
                            })
                          }
                        />
                      </div>
                      <div className="flex items-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          onClick={() => removeSubtitleRow(row.id)}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))}
                </section>

                <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
                  <div>
                    <h2 className="text-lg font-semibold">
                      Skip opening/ending
                    </h2>
                    <p className="text-xs text-muted">
                      Optional. Times in seconds; ranges must be ordered, in
                      bounds, and non-overlapping.
                    </p>
                  </div>
                  {(["opening", "ending"] as const).map((kind) => {
                    const isOpening = kind === "opening";
                    const start = isOpening ? openingStart : endingStart;
                    const end = isOpening ? openingEnd : endingEnd;
                    const setStart = isOpening
                      ? setOpeningStart
                      : setEndingStart;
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
                            placeholder="Start seconds"
                          />
                          <Input
                            aria-label={`${skipRangeLabel(kind)} end seconds`}
                            type="number"
                            min={0}
                            step="0.1"
                            value={end}
                            onChange={(event) => setEnd(event.target.value)}
                            placeholder="End seconds"
                          />
                        </div>
                      </fieldset>
                    );
                  })}
                </section>
              </div>
            </details>
          </fieldset>

          <div className="mt-5 space-y-3">
            {error && (
              <Alert variant="danger" role="alert">
                {error}
              </Alert>
            )}
            <div role="status">
              {status && (
                <Alert variant="info">
                  {status}
                  {progress !== null && (
                    <span className="ml-2 font-mono">{progress}%</span>
                  )}
                </Alert>
              )}
            </div>
            {progress !== null && (
              <progress
                className="h-2 w-full accent-primary"
                value={progress}
                max={100}
                aria-label="Upload progress"
              />
            )}
            {publishedEpisodeId && error ? (
              <Link
                to="/admin/episodes/$episodeId"
                params={{ episodeId: publishedEpisodeId }}
                className="text-sm font-semibold text-primary underline"
              >
                Open episode to manage subtitles and skip times
              </Link>
            ) : (
              <Button
                type="submit"
                disabled={
                  !selectedSeason || submitting || publishedEpisodeId !== null
                }
              >
                {submitting ? "Uploading…" : "Upload episode"}
              </Button>
            )}
          </div>
        </form>
      )}
    </main>
  );
}

function parsePositiveInt(value: string, label: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`Enter a ${label} of 1 or higher.`);
  }
  return parsed;
}
