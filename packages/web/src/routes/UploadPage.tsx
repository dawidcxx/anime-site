import {
  type SkipRangeInput,
  skipRangeLabel,
  uuidFromString,
  validateSkipRanges,
} from "@anime-site/common";
import { Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { mutate } from "swr";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Inputs";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi, membersApi } from "@/lib/apis";
import { readMediaDuration, toErrorMessage } from "@/lib/media";
import { uploadFile } from "@/lib/upload";

const NEW_OPTION = "__new__";

type SubtitleRow = {
  id: number;
  languageTag: string;
  label: string;
  file: File | null;
};

export function UploadPage() {
  const navigate = useNavigate();
  const {
    data: catalog,
    error: catalogError,
    isLoading: catalogLoading,
    reload: reloadCatalog,
  } = useLoading("catalog", () => catalogApi.list());
  const {
    data: me,
    error: meError,
    isLoading: meLoading,
  } = useLoading("me", () => membersApi.me());

  const [animeChoice, setAnimeChoice] = useState(NEW_OPTION);
  const [newAnimeTitle, setNewAnimeTitle] = useState("");
  const [seasonChoice, setSeasonChoice] = useState(NEW_OPTION);
  const [seasonNumber, setSeasonNumber] = useState("1");
  const [seasonDisplayTitle, setSeasonDisplayTitle] = useState("");
  const [seasonDescription, setSeasonDescription] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [episodeNumber, setEpisodeNumber] = useState("1");
  const [episodeTitle, setEpisodeTitle] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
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

  const createdAnimeIdRef = useRef<string | null>(null);
  const createdSeasonIdRef = useRef<string | null>(null);
  const createdCoverMediaIdRef = useRef<string | null>(null);

  const animeList = catalog?.anime ?? [];
  const selectedAnime = animeList.find((entry) => entry.id === animeChoice);
  const creatingAnime = animeChoice === NEW_OPTION;
  const creatingSeason = creatingAnime || seasonChoice === NEW_OPTION;

  const onAnimeChange = (value: string) => {
    setAnimeChoice(value);
    createdAnimeIdRef.current = null;
    createdSeasonIdRef.current = null;
    createdCoverMediaIdRef.current = null;
    if (value === NEW_OPTION) {
      setSeasonChoice(NEW_OPTION);
    } else {
      const found = animeList.find((entry) => entry.id === value);
      setSeasonChoice(found?.seasons[0]?.id ?? NEW_OPTION);
    }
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
    if (!me?.isUploader) {
      setError("Only the configured uploader can add episodes.");
      return;
    }

    setSubmitting(true);
    let published = false;
    try {
      if (creatingAnime && !newAnimeTitle.trim()) {
        throw new Error("Enter a title for the new anime.");
      }
      if (creatingSeason) {
        if (!coverFile)
          throw new Error("Choose a cover image for the new season.");
        if (!seasonDescription.trim()) {
          throw new Error("Enter a description for the new season.");
        }
        parsePositiveInt(seasonNumber, "season number");
      }
      if (!videoFile) throw new Error("Choose an MP4 file for the episode.");
      parsePositiveInt(episodeNumber, "episode number");
      for (const row of subtitleRows) {
        if (!row.languageTag.trim() || !row.label.trim() || !row.file) {
          throw new Error(
            "Fill in the language, label, and WebVTT file for each subtitle track.",
          );
        }
      }

      const ranges: SkipRangeInput[] = [];
      const openingRange = buildRange("opening", openingStart, openingEnd);
      if (openingRange) ranges.push(openingRange);
      const endingRange = buildRange("ending", endingStart, endingEnd);
      if (endingRange) ranges.push(endingRange);

      setStatus("Checking episode details…");
      const durationSeconds = ranges.length
        ? await readMediaDuration(videoFile)
        : undefined;
      const rangeError = validateSkipRanges(ranges, durationSeconds);
      if (rangeError) throw new Error(rangeError);

      let animeId = creatingAnime ? createdAnimeIdRef.current : animeChoice;
      if (!animeId) {
        setStatus("Creating anime…");
        const createdAnime = await catalogApi.createAnime({
          body: { title: newAnimeTitle.trim() },
        });
        animeId = createdAnime.id;
        createdAnimeIdRef.current = animeId;
      }

      let seasonId = creatingSeason ? createdSeasonIdRef.current : seasonChoice;
      if (!seasonId) {
        let coverMediaId = createdCoverMediaIdRef.current;
        if (!coverMediaId) {
          setStatus("Uploading cover image…");
          const cover = await uploadFile(coverFile!, "cover", (done, total) =>
            setProgress(Math.round((done / total) * 100)),
          );
          coverMediaId = cover.mediaId;
          createdCoverMediaIdRef.current = coverMediaId;
        }
        setStatus("Creating season…");
        setProgress(null);
        const createdSeason = await catalogApi.createSeason({
          body: {
            animeId: uuidFromString(animeId),
            seasonNumber: parsePositiveInt(seasonNumber, "season number"),
            displayTitle: seasonDisplayTitle.trim() || null,
            description: seasonDescription.trim(),
            coverMediaId: uuidFromString(coverMediaId),
          },
        });
        seasonId = createdSeason.id;
        createdSeasonIdRef.current = seasonId;
        await reloadCatalog();
      }

      setStatus("Uploading episode video…");
      setProgress(0);
      const uploadedVideo = await uploadFile(
        videoFile,
        "video",
        (done, total) => setProgress(Math.round((done / total) * 100)),
      );

      setStatus("Creating episode…");
      setProgress(null);
      const episode = await catalogApi.createEpisode({
        body: {
          seasonId: uuidFromString(seasonId),
          episodeNumber: parsePositiveInt(episodeNumber, "episode number"),
          title: episodeTitle.trim() || null,
          videoMediaId: uuidFromString(uploadedVideo.mediaId),
        },
      });
      published = true;
      setPublishedEpisodeId(episode.id);
      void mutate(`season:${seasonId}`, undefined, { revalidate: true });
      void reloadCatalog();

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
        to: "/episodes/$episodeId",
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
        Choose an MP4, then pick where it belongs in the library.
      </p>

      {meError && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(meError, "Failed to check uploader access")}
        </Alert>
      )}
      {meLoading && <p className="mt-5 text-sm text-muted">Checking access…</p>}
      {me && !me.isUploader && (
        <Alert variant="danger" className="mt-5" role="alert">
          Only the configured uploader can add or edit catalog entries.
        </Alert>
      )}

      {catalogError && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(catalogError, "Failed to load the catalog")}
        </Alert>
      )}

      {me?.isUploader && (
        <form className="mt-6" onSubmit={onSubmit}>
          <fieldset
            disabled={submitting || publishedEpisodeId !== null}
            className="min-w-0 space-y-5"
          >
            <section className="grid gap-3 rounded-2xl border border-primary/30 bg-surface p-5">
              <label htmlFor="episode-video" className="text-lg font-semibold">
                Episode video
              </label>
              <Input
                id="episode-video"
                type="file"
                accept="video/mp4,.mp4"
                aria-describedby="episode-video-help"
                onChange={(event) =>
                  setVideoFile(event.target.files?.[0] ?? null)
                }
              />
              <p id="episode-video-help" className="text-xs text-muted">
                {videoFile
                  ? `${(videoFile.size / (1024 * 1024)).toFixed(2)} MB`
                  : "Choose a browser-compatible MP4 (H.264 recommended)."}
              </p>
            </section>
            <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
              <h2 className="text-lg font-semibold">Anime and season</h2>
              {catalogLoading && (
                <p className="text-sm text-muted">Loading catalog…</p>
              )}
              <div className="grid gap-2">
                <label htmlFor="anime-choice" className="text-sm font-medium">
                  Anime
                </label>
                <select
                  id="anime-choice"
                  value={animeChoice}
                  onChange={(event) => onAnimeChange(event.target.value)}
                  className="min-h-10 rounded-md border border-control bg-background px-3 py-2 text-sm text-foreground"
                >
                  <option value={NEW_OPTION}>Create new anime…</option>
                  {animeList.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.title}
                    </option>
                  ))}
                </select>
              </div>

              {creatingAnime && (
                <div className="grid gap-2">
                  <label
                    htmlFor="new-anime-title"
                    className="text-sm font-medium"
                  >
                    New anime title
                  </label>
                  <Input
                    id="new-anime-title"
                    value={newAnimeTitle}
                    onChange={(event) => setNewAnimeTitle(event.target.value)}
                    placeholder="e.g. Frieren"
                  />
                </div>
              )}

              {!creatingAnime && (
                <div className="grid gap-2">
                  <label
                    htmlFor="season-choice"
                    className="text-sm font-medium"
                  >
                    Season
                  </label>
                  <select
                    id="season-choice"
                    value={seasonChoice}
                    onChange={(event) => {
                      setSeasonChoice(event.target.value);
                      createdSeasonIdRef.current = null;
                      createdCoverMediaIdRef.current = null;
                    }}
                    className="min-h-10 rounded-md border border-control bg-background px-3 py-2 text-sm text-foreground"
                  >
                    <option value={NEW_OPTION}>Create new season…</option>
                    {selectedAnime?.seasons.map((season) => (
                      <option key={season.id} value={season.id}>
                        Season {season.seasonNumber}
                        {season.displayTitle ? ` — ${season.displayTitle}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {creatingSeason && (
                <div className="grid gap-4 rounded-xl border border-line bg-background/40 p-4">
                  <h3 className="text-sm font-semibold">New season details</h3>
                  <div className="grid gap-2">
                    <label
                      htmlFor="season-number"
                      className="text-sm font-medium"
                    >
                      Season number
                    </label>
                    <Input
                      id="season-number"
                      type="number"
                      min={1}
                      step={1}
                      value={seasonNumber}
                      onChange={(event) => setSeasonNumber(event.target.value)}
                    />
                  </div>
                  <div className="grid gap-2">
                    <label
                      htmlFor="season-display-title"
                      className="text-sm font-medium"
                    >
                      Display title (optional)
                    </label>
                    <Input
                      id="season-display-title"
                      value={seasonDisplayTitle}
                      onChange={(event) =>
                        setSeasonDisplayTitle(event.target.value)
                      }
                      placeholder="e.g. The Journey's End"
                    />
                  </div>
                  <div className="grid gap-2">
                    <label
                      htmlFor="season-description"
                      className="text-sm font-medium"
                    >
                      Description
                    </label>
                    <Textarea
                      id="season-description"
                      value={seasonDescription}
                      onChange={(event) =>
                        setSeasonDescription(event.target.value)
                      }
                      placeholder="A short description of this season."
                    />
                  </div>
                  <div className="grid gap-2">
                    <label
                      htmlFor="season-cover"
                      className="text-sm font-medium"
                    >
                      Cover image
                    </label>
                    <Input
                      id="season-cover"
                      type="file"
                      accept="image/*"
                      onChange={(event) => {
                        setCoverFile(event.target.files?.[0] ?? null);
                        createdCoverMediaIdRef.current = null;
                      }}
                    />
                    {coverFile && (
                      <p className="text-xs text-muted">{coverFile.name}</p>
                    )}
                  </div>
                </div>
              )}
            </section>

            <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
              <h2 className="text-lg font-semibold">Episode</h2>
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
                to="/episodes/$episodeId"
                params={{ episodeId: publishedEpisodeId }}
                className="text-sm font-semibold text-primary underline"
              >
                Open episode to manage subtitles and skip times
              </Link>
            ) : (
              <Button
                type="submit"
                disabled={submitting || publishedEpisodeId !== null}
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

function buildRange(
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