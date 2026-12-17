import {
  assertNever,
  type SnatcherRelease,
  type SnatcherReleaseFile,
  type SnatchTarget,
  snatcherReleaseFileKind,
  guessEpisodeNumber,
  uuidFromString,
} from "@anime-site/common";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Input } from "@/components/ui/Inputs";
import { RadioGroup } from "@/components/ui/RadioGroup";
import { Select } from "@/components/ui/Select";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi, membersApi, snatcherApi } from "@/lib/apis";
import { formatBytes } from "@/lib/format";
import { toErrorMessage } from "@/lib/media";

type Variant = SnatchTarget["type"];

type SeriesRow = {
  fileIndex: number;
  include: boolean;
  seasonId: string;
  episodeNumber: string;
};

export function SnatcherNewPage() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { release?: unknown };
  const initialReleaseUrl =
    typeof search.release === "string" ? search.release : "";

  const { data: me, error: meError, isLoading: meLoading } = useLoading(
    "me",
    () => membersApi.me(),
  );
  const {
    data: catalog,
    error: catalogError,
    isLoading: catalogLoading,
  } = useLoading("catalog", () => catalogApi.list());
  const { data: snatcherStatus } = useLoading("snatcher:status", () =>
    snatcherApi.status(),
  );
  const snatcherReady = snatcherStatus?.state === "connected";

  const [url, setUrl] = useState(initialReleaseUrl);
  const [inspecting, setInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [release, setRelease] = useState<SnatcherRelease | null>(null);
  const [animeId, setAnimeId] = useState("");
  const [variant, setVariant] = useState<Variant>("episode");
  const [seasonId, setSeasonId] = useState("");
  const [episodeNumber, setEpisodeNumber] = useState("1");
  const [singleFileIndex, setSingleFileIndex] = useState("");
  const [fromEpisode, setFromEpisode] = useState("1");
  const [throughEpisode, setThroughEpisode] = useState("2");
  const [rangeFiles, setRangeFiles] = useState<Record<number, string>>({});
  const [seriesRows, setSeriesRows] = useState<SeriesRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const autoInspectedRef = useRef(false);

  const selectedAnime = catalog?.anime.find((item) => item.id === animeId);
  const videoFiles =
    release?.files.filter(
      (file) => snatcherReleaseFileKind(file) === "video",
    ) ?? [];
  const seasons = selectedAnime?.seasons ?? [];

  const applyRelease = (data: SnatcherRelease) => {
    setRelease(data);
    const videos = data.files.filter(
      (file) => snatcherReleaseFileKind(file) === "video",
    );
    const guesses = videos
      .map((file) => guessEpisodeNumber(file.relativePath))
      .filter((value): value is number => value !== null);
    const minGuess = guesses.length > 0 ? Math.min(...guesses) : 1;
    const maxGuess = guesses.length > 0 ? Math.max(...guesses) : minGuess + 1;
    const firstGuessFile =
      videos.find(
        (file) => guessEpisodeNumber(file.relativePath) === minGuess,
      ) ?? videos[0];
    setVariant("episode");
    setEpisodeNumber(String(minGuess));
    setSingleFileIndex(firstGuessFile ? String(firstGuessFile.index) : "");
    setFromEpisode(String(minGuess));
    setThroughEpisode(String(Math.max(minGuess + 1, maxGuess)));
    const nextRange: Record<number, string> = {};
    for (const file of videos) {
      const guessed = guessEpisodeNumber(file.relativePath);
      if (guessed !== null && nextRange[guessed] === undefined) {
        nextRange[guessed] = String(file.index);
      }
    }
    setRangeFiles(nextRange);
    const defaultSeasonId =
      selectedAnime?.seasons[0]?.id ?? seasons[0]?.id ?? "";
    setSeriesRows(
      videos.map((file) => {
        const guessed = guessEpisodeNumber(file.relativePath);
        return {
          fileIndex: file.index,
          include: true,
          seasonId: defaultSeasonId,
          episodeNumber: guessed === null ? "" : String(guessed),
        };
      }),
    );
  };

  const inspectUrl = async (input: string) => {
    if (!input.trim()) {
      setInspectError("Paste a Nyaa release link first.");
      return;
    }
    setInspecting(true);
    setInspectError(null);
    setSubmitError(null);
    try {
      const result = await snatcherApi.inspectRelease({
        body: { url: input.trim() },
      });
      applyRelease(result);
    } catch (error) {
      setRelease(null);
      setInspectError(toErrorMessage(error, "Failed to inspect the release"));
    } finally {
      setInspecting(false);
    }
  };

  useEffect(() => {
    if (!initialReleaseUrl || autoInspectedRef.current) return;
    autoInspectedRef.current = true;
    void inspectUrl(initialReleaseUrl);
  }, [initialReleaseUrl]);

  const selectAnime = (value: string) => {
    setAnimeId(value);
    const anime = catalog?.anime.find((item) => item.id === value);
    const defaultSeasonId = anime?.seasons[0]?.id ?? "";
    setSeasonId(defaultSeasonId);
    setSeriesRows((rows) =>
      rows.map((row) => ({ ...row, seasonId: defaultSeasonId })),
    );
  };

  const draftPublishCount = (() => {
    if (variant === "episode") return 1;
    if (variant === "series") {
      return seriesRows.filter((row) => row.include).length;
    }
    const from = Number(fromEpisode);
    const through = Number(throughEpisode);
    if (
      Number.isInteger(from) &&
      Number.isInteger(through) &&
      from > 0 &&
      through > from &&
      through - from <= 200
    ) {
      return through - from + 1;
    }
    return 0;
  })();

  const rangeEpisodeNumbers = (() => {
    const from = Number(fromEpisode);
    const through = Number(throughEpisode);
    if (
      !Number.isInteger(from) ||
      !Number.isInteger(through) ||
      from < 1 ||
      through <= from ||
      through - from > 200
    ) {
      return [];
    }
    return Array.from({ length: through - from + 1 }, (_, index) => from + index);
  })();

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitError(null);
    if (!me?.isUploader) {
      setSubmitError("Only the configured uploader can start a snatch.");
      return;
    }
    if (!release) {
      setSubmitError("Inspect a Nyaa release first.");
      return;
    }
    if (!selectedAnime) {
      setSubmitError("Choose an anime for the release.");
      return;
    }
    setSubmitting(true);
    try {
      const target = buildTarget({
        variant,
        animeId: selectedAnime.id,
        seasonId,
        episodeNumber,
        fromEpisode,
        throughEpisode,
      });
      const assignments = buildAssignments({
        target,
        release,
        videoFiles,
        episodeNumber,
        singleFileIndex,
        fromEpisode,
        throughEpisode,
        rangeFiles,
        seriesRows,
        animeId: selectedAnime.id,
        seasons,
      });
      const created = await snatcherApi.createJob({
        body: {
          releaseId: release.releaseId,
          infoHash: release.infoHash,
          target,
          assignments,
        },
      });
      navigate({
        to: "/snatcher/jobs/$jobId",
        params: { jobId: created.id },
      });
    } catch (error) {
      setSubmitError(toErrorMessage(error, "Failed to start the snatch"));
    } finally {
      setSubmitting(false);
    }
  };

  const returnRelease = url.trim() || (release ? `https://nyaa.si/view/${release.releaseId}` : "");
  const registerSearch = {
    returnTo: "snatcher",
    ...(returnRelease ? { release: returnRelease } : {}),
  };
  const disabled = !snatcherReady || submitting || inspecting;

  return (
    <main className="mx-auto w-full min-w-0 max-w-4xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-widest text-primary uppercase">
            Snatcher
          </p>
          <h1 className="mt-1 text-3xl font-semibold">New snatch</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Paste a Nyaa.si release link, inspect its files, then choose which
            episodes to publish. The full torrent is downloaded so it can be
            seeded.
          </p>
        </div>
        <Link
          to="/snatcher/jobs"
          className={buttonClasses("ghost", "sm")}
        >
          View jobs
        </Link>
      </div>

      {meError && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(meError, "Failed to check uploader access")}
        </Alert>
      )}
      {meLoading && <p className="mt-5 text-sm text-muted">Checking access…</p>}
      {me && !me.isUploader && (
        <Alert variant="danger" className="mt-5" role="alert">
          Only the configured uploader can use Snatcher.
        </Alert>
      )}
      {snatcherStatus?.state === "disabled" && (
        <Alert variant="warning" className="mt-5" role="alert">
          The Snatcher service is disabled in this deployment.
        </Alert>
      )}
      {snatcherStatus?.state === "unavailable" && (
        <Alert variant="danger" className="mt-5" role="alert">
          The Snatcher service is unavailable. Check the service and try again.
        </Alert>
      )}
      {catalogError && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(catalogError, "Failed to load the catalog")}
        </Alert>
      )}

      {me?.isUploader && (
        <form className="mt-6 space-y-5" onSubmit={onSubmit}>
          <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
            <label htmlFor="nyaa-url" className="text-lg font-semibold">
              Nyaa.si release link
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="nyaa-url"
                value={url}
                disabled={disabled}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://nyaa.si/view/1234567"
              />
              <Button
                type="button"
                variant="secondary"
                disabled={disabled}
                onClick={() => void inspectUrl(url)}
              >
                {inspecting ? "Inspecting…" : "Inspect release"}
              </Button>
            </div>
            {inspectError && (
              <Alert variant="danger" role="alert">
                {inspectError}
              </Alert>
            )}
          </section>

          {release && (
            <>
              <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold wrap-anywhere">
                      {release.title}
                    </h2>
                    <p className="mt-1 text-sm text-muted">
                      Release {release.releaseId} · {release.files.length} files
                      · {formatBytes(release.sizeBytes)}
                    </p>
                  </div>
                  <Badge variant="accent">
                    {videoFiles.length} video
                    {videoFiles.length === 1 ? "" : " files"}
                  </Badge>
                </div>
                <p className="font-mono text-xs break-all text-muted">
                  {release.infoHash}
                </p>
                <details className="rounded-xl border border-line bg-background/40">
                  <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
                    Release file list
                  </summary>
                  <ul className="space-y-1 border-t border-line px-4 py-3 text-xs">
                    {release.files.map((file) => (
                      <li
                        key={file.index}
                        className="flex items-start justify-between gap-3"
                      >
                        <span className="min-w-0 break-all">
                          {file.relativePath}
                        </span>
                        <span className="shrink-0 font-mono text-muted">
                          {formatBytes(file.sizeBytes)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
                {videoFiles.length === 0 && (
                  <Alert variant="warning" role="alert">
                    This release contains no video files that can be published.
                  </Alert>
                )}
              </section>

              <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
                <h2 className="text-lg font-semibold">Destination</h2>
                {catalogLoading && (
                  <p className="text-sm text-muted">Loading catalog…</p>
                )}
                <div className="grid gap-2">
                  <label htmlFor="snatch-anime" className="text-sm font-medium">
                    Anime
                  </label>
                  <Select
                    id="snatch-anime"
                    value={animeId}
                    disabled={disabled}
                    onChange={(event) => selectAnime(event.target.value)}
                  >
                    <option value="">Select an anime…</option>
                    {catalog?.anime.map((anime) => (
                      <option key={anime.id} value={anime.id}>
                        {anime.title}
                      </option>
                    ))}
                  </Select>
                  {catalog && catalog.anime.length === 0 && (
                    <p className="text-xs text-muted">
                      No anime registered yet.{" "}
                      <Link
                         to="/admin/register"
                        search={registerSearch}
                        className="font-semibold text-primary underline"
                      >
                        Register anime
                      </Link>{" "}
                      first.
                    </p>
                  )}
                  {selectedAnime && seasons.length === 0 && (
                    <p className="text-xs text-warning">
                      {selectedAnime.title} has no seasons yet.{" "}
                      <Link
                         to="/admin/register"
                        search={{ ...registerSearch, animeId: selectedAnime.id }}
                        className="font-semibold underline"
                      >
                        Add a season
                      </Link>{" "}
                      to choose destinations.
                    </p>
                  )}
                </div>

                <RadioGroup
                  label="Import as"
                  name="snatch-target-type"
                  value={variant}
                  disabled={disabled}
                  onChange={(value) => setVariant(value)}
                  options={[
                    {
                      value: "episode",
                      label: "Episode",
                      description: "One video to one episode",
                    },
                    {
                      value: "series",
                      label: "Series",
                      description: "A batch across one or more seasons",
                    },
                    {
                      value: "episodeRange",
                      label: "Episode range",
                      description: "Consecutive episodes in one season",
                    },
                  ]}
                />

                {variant === "episode" && (
                  <div className="grid gap-4 rounded-xl border border-line bg-background/40 p-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <label
                        htmlFor="snatch-season"
                        className="text-sm font-medium"
                      >
                        Season
                      </label>
                      <Select
                        id="snatch-season"
                        value={seasonId}
                        disabled={disabled || !selectedAnime}
                        onChange={(event) => setSeasonId(event.target.value)}
                      >
                        <option value="">Select a season…</option>
                        {seasons.map((season) => (
                          <option key={season.id} value={season.id}>
                            Season {season.seasonNumber}
                            {season.displayTitle
                              ? ` — ${season.displayTitle}`
                              : ""}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <label
                        htmlFor="snatch-episode"
                        className="text-sm font-medium"
                      >
                        Episode number
                      </label>
                      <Input
                        id="snatch-episode"
                        type="number"
                        min={1}
                        step={1}
                        value={episodeNumber}
                        disabled={disabled}
                        onChange={(event) =>
                          setEpisodeNumber(event.target.value)
                        }
                      />
                    </div>
                    <div className="grid gap-2 sm:col-span-2">
                      <label
                        htmlFor="snatch-episode-file"
                        className="text-sm font-medium"
                      >
                        Source video
                      </label>
                      <Select
                        id="snatch-episode-file"
                        value={singleFileIndex}
                        disabled={disabled || videoFiles.length === 0}
                        onChange={(event) =>
                          setSingleFileIndex(event.target.value)
                        }
                      >
                        <option value="">Select a source video…</option>
                        {videoFileOptions(videoFiles)}
                      </Select>
                    </div>
                  </div>
                )}

                {variant === "episodeRange" && (
                  <div className="space-y-4 rounded-xl border border-line bg-background/40 p-4">
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="grid gap-2">
                        <label
                          htmlFor="snatch-range-season"
                          className="text-sm font-medium"
                        >
                          Season
                        </label>
                        <Select
                          id="snatch-range-season"
                          value={seasonId}
                          disabled={disabled || !selectedAnime}
                          onChange={(event) => setSeasonId(event.target.value)}
                        >
                          <option value="">Select a season…</option>
                          {seasons.map((season) => (
                            <option key={season.id} value={season.id}>
                              Season {season.seasonNumber}
                              {season.displayTitle
                                ? ` — ${season.displayTitle}`
                                : ""}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="grid gap-2">
                        <label
                          htmlFor="snatch-range-from"
                          className="text-sm font-medium"
                        >
                          From episode
                        </label>
                        <Input
                          id="snatch-range-from"
                          type="number"
                          min={1}
                          step={1}
                          value={fromEpisode}
                          disabled={disabled}
                          onChange={(event) =>
                            setFromEpisode(event.target.value)
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <label
                          htmlFor="snatch-range-through"
                          className="text-sm font-medium"
                        >
                          Through episode
                        </label>
                        <Input
                          id="snatch-range-through"
                          type="number"
                          min={1}
                          step={1}
                          value={throughEpisode}
                          disabled={disabled}
                          onChange={(event) =>
                            setThroughEpisode(event.target.value)
                          }
                        />
                      </div>
                    </div>
                    {rangeEpisodeNumbers.length === 0 ? (
                      <p className="text-xs text-muted">
                        Choose a valid range with the ending episode greater
                        than the starting episode.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {rangeEpisodeNumbers.map((number) => (
                          <div
                            key={number}
                            className="grid items-center gap-2 sm:grid-cols-[7rem_1fr]"
                          >
                            <span className="font-mono text-sm text-primary">
                              Episode {number}
                            </span>
                            <Select
                              aria-label={`Source video for episode ${number}`}
                              value={rangeFiles[number] ?? ""}
                              disabled={disabled || videoFiles.length === 0}
                              onChange={(event) =>
                                setRangeFiles((current) => ({
                                  ...current,
                                  [number]: event.target.value,
                                }))
                              }
                            >
                              <option value="">Select a source video…</option>
                              {videoFileOptions(videoFiles)}
                            </Select>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {variant === "series" && (
                  <div className="space-y-3 rounded-xl border border-line bg-background/40 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">
                        Episode assignments
                      </h3>
                      <p className="text-xs text-muted">
                        Uncheck extras or videos you do not want to publish.
                      </p>
                    </div>
                    {videoFiles.length === 0 ? (
                      <p className="text-xs text-muted">
                        No video files are available in this release.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {seriesRows.map((row) => {
                          const file = release.files.find(
                            (candidate) => candidate.index === row.fileIndex,
                          );
                          if (!file) return null;
                          return (
                            <div
                              key={row.fileIndex}
                              className="grid min-w-0 gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-[1fr_10rem_8rem]"
                            >
                              <label className="flex min-w-0 items-start gap-2 text-xs">
                                <input
                                  type="checkbox"
                                  checked={row.include}
                                  disabled={disabled}
                                  onChange={(event) =>
                                    setSeriesRows((rows) =>
                                      rows.map((item) =>
                                        item.fileIndex === row.fileIndex
                                          ? {
                                              ...item,
                                              include: event.target.checked,
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="mt-0.5 size-4 shrink-0 accent-primary"
                                />
                                <span className="min-w-0">
                                  <span className="block break-all font-medium text-foreground">
                                    {file.relativePath}
                                  </span>
                                  <span className="mt-0.5 block font-mono text-muted">
                                    {formatBytes(file.sizeBytes)}
                                  </span>
                                </span>
                              </label>
                              <label className="grid gap-1 text-xs">
                                <span className="text-muted">Season</span>
                                <Select
                                  value={row.seasonId}
                                  disabled={
                                    disabled ||
                                    !row.include ||
                                    !selectedAnime
                                  }
                                  onChange={(event) =>
                                    setSeriesRows((rows) =>
                                      rows.map((item) =>
                                        item.fileIndex === row.fileIndex
                                          ? {
                                              ...item,
                                              seasonId: event.target.value,
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                >
                                  <option value="">Select…</option>
                                  {seasons.map((season) => (
                                    <option key={season.id} value={season.id}>
                                      Season {season.seasonNumber}
                                    </option>
                                  ))}
                                </Select>
                              </label>
                              <label className="grid gap-1 text-xs">
                                <span className="text-muted">Episode</span>
                                <Input
                                  type="number"
                                  min={1}
                                  step={1}
                                  value={row.episodeNumber}
                                  disabled={disabled || !row.include}
                                  onChange={(event) =>
                                    setSeriesRows((rows) =>
                                      rows.map((item) =>
                                        item.fileIndex === row.fileIndex
                                          ? {
                                              ...item,
                                              episodeNumber:
                                                event.target.value,
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                />
                              </label>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>

              <section className="space-y-3 rounded-2xl border border-primary/30 bg-surface p-5">
                <p className="text-sm text-muted">
                  Download and seed all {release.files.length} files (
                  {formatBytes(release.sizeBytes)}) · Publish{" "}
                  {draftPublishCount}{" "}
                  {draftPublishCount === 1 ? "episode" : "episodes"}
                </p>
                {submitError && (
                  <Alert variant="danger" role="alert">
                    {submitError}
                  </Alert>
                )}
                <Button
                  type="submit"
                  disabled={
                    disabled ||
                    !selectedAnime ||
                    videoFiles.length === 0 ||
                    seasons.length === 0
                  }
                >
                  {submitting ? "Starting…" : "Start snatch"}
                </Button>
              </section>
            </>
          )}
        </form>
      )}
    </main>
  );
}

function videoFileOptions(files: SnatcherReleaseFile[]) {
  return files.map((file) => (
    <option key={file.index} value={String(file.index)}>
      {file.relativePath} ({formatBytes(file.sizeBytes)})
    </option>
  ));
}

function parsePositive(value: string, label: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`Enter a ${label} of 1 or higher.`);
  }
  return parsed;
}

function parseVideoIndex(value: string, videos: SnatcherReleaseFile[]): number {
  if (value === "") throw new Error("Choose a source video for every destination.");
  const index = Number(value);
  if (!Number.isInteger(index) || !videos.some((file) => file.index === index)) {
    throw new Error("Choose a valid source video for every destination.");
  }
  return index;
}

function buildTarget(input: {
  variant: Variant;
  animeId: string;
  seasonId: string;
  episodeNumber: string;
  fromEpisode: string;
  throughEpisode: string;
}): SnatchTarget {
  switch (input.variant) {
    case "episode": {
      if (!input.seasonId) throw new Error("Choose a season.");
      return {
        type: "episode",
        seasonId: uuidFromString(input.seasonId),
        episodeNumber: parsePositive(input.episodeNumber, "episode number"),
      };
    }
    case "episodeRange": {
      if (!input.seasonId) throw new Error("Choose a season.");
      const from = parsePositive(input.fromEpisode, "starting episode");
      const through = parsePositive(input.throughEpisode, "ending episode");
      if (from >= through) {
        throw new Error("The ending episode must be greater than the starting episode.");
      }
      if (through - from > 200) {
        throw new Error("Choose an episode range of 200 episodes or fewer.");
      }
      return {
        type: "episodeRange",
        seasonId: uuidFromString(input.seasonId),
        from,
        through,
      };
    }
    case "series":
      return {
        type: "series",
        animeId: uuidFromString(input.animeId),
      };
    default:
      return assertNever(input.variant);
  }
}

function buildAssignments(input: {
  target: SnatchTarget;
  release: SnatcherRelease;
  videoFiles: SnatcherReleaseFile[];
  episodeNumber: string;
  singleFileIndex: string;
  fromEpisode: string;
  throughEpisode: string;
  rangeFiles: Record<number, string>;
  seriesRows: SeriesRow[];
  animeId: string;
  seasons: Array<{ id: string; seasonNumber: number }>;
}) {
  const assignments: Array<{
    fileIndex: number;
    seasonId: ReturnType<typeof uuidFromString>;
    episodeNumber: number;
  }> = [];
  switch (input.target.type) {
    case "episode": {
      assignments.push({
        fileIndex: parseVideoIndex(input.singleFileIndex, input.videoFiles),
        seasonId: input.target.seasonId,
        episodeNumber: input.target.episodeNumber,
      });
      break;
    }
    case "episodeRange": {
      for (
        let number = input.target.from;
        number <= input.target.through;
        number += 1
      ) {
        assignments.push({
          fileIndex: parseVideoIndex(
            input.rangeFiles[number] ?? "",
            input.videoFiles,
          ),
          seasonId: input.target.seasonId,
          episodeNumber: number,
        });
      }
      break;
    }
    case "series": {
      const included = input.seriesRows.filter((row) => row.include);
      if (included.length === 0) {
        throw new Error("Select at least one video to publish.");
      }
      const destinations = new Set<string>();
      for (const row of included) {
        if (!row.seasonId) throw new Error("Choose a season for every selected video.");
        const season = input.seasons.find((item) => item.id === row.seasonId);
        if (!season) throw new Error("Choose a valid season for every selected video.");
        const episodeNumber = parsePositive(
          row.episodeNumber,
          "episode number for every selected video",
        );
        const destinationKey = `${row.seasonId}:${episodeNumber}`;
        if (destinations.has(destinationKey)) {
          throw new Error(
            `Episode ${episodeNumber} is assigned more than once in the same season.`,
          );
        }
        destinations.add(destinationKey);
        assignments.push({
          fileIndex: parseVideoIndex(String(row.fileIndex), input.videoFiles),
          seasonId: uuidFromString(row.seasonId),
          episodeNumber,
        });
      }
      break;
    }
    default:
      return assertNever(input.target);
  }
  const seenFiles = new Set<number>();
  for (const assignment of assignments) {
    if (seenFiles.has(assignment.fileIndex)) {
      throw new Error("The same source video cannot be assigned to two episodes.");
    }
    seenFiles.add(assignment.fileIndex);
  }
  if (assignments.length === 0) {
    throw new Error("Select at least one episode to publish.");
  }
  return assignments;
}
