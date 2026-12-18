import type {
  AdminEpisodeVideo,
  AnimeLanguage,
  UpdateEpisodeVideoRequest,
  Uuid,
} from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { type FormEvent, Fragment, useState } from "react";
import { animeLanguageLabels } from "@/components/AnimeLanguageSelect";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Inputs";
import { Select } from "@/components/ui/Select";
import { VideoPlayer } from "@/components/VideoPlayer";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi } from "@/lib/apis";
import { formatBytes, formatDate } from "@/lib/format";
import { toErrorMessage } from "@/lib/media";

type SortColumn = "createdAt" | "sizeBytes";

export function AdminVideosPage() {
  const { data, error, isLoading, mutate } = useLoading(
    "admin:episode-videos",
    () => catalogApi.listEpisodeVideos(),
    { refreshInterval: 3_000 },
  );
  const [sort, setSort] = useState<{ column: SortColumn; descending: boolean }>(
    {
      column: "createdAt",
      descending: true,
    },
  );
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState("");
  const [expandedId, setExpandedId] = useState<Uuid>();
  const [notice, setNotice] = useState("");
  const videos = data?.videos ?? [];
  const searchTerms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const results = videos
    .filter((video) => {
      if (language && video.audioLanguage !== language) return false;
      const text = [
        video.animeTitle,
        video.episodeTitle,
        `Episode ${video.episodeNumber}`,
        `S${video.seasonNumber} E${video.episodeNumber}`,
        `S${video.seasonNumber}E${video.episodeNumber}`,
        video.audioLanguage,
        animeLanguageLabels[video.audioLanguage],
        video.label,
        video.filename,
      ]
        .join(" ")
        .toLowerCase();
      return searchTerms.every((term) => text.includes(term));
    })
    .sort((a, b) => {
      const difference =
        sort.column === "sizeBytes"
          ? a.sizeBytes - b.sizeBytes
          : a.createdAt.getTime() - b.createdAt.getTime();
      return sort.descending ? -difference : difference;
    });

  function changeSort(column: SortColumn) {
    setSort((current) => ({
      column,
      descending: current.column !== column || !current.descending,
    }));
  }

  function sortDirection(column: SortColumn) {
    if (sort.column !== column) return undefined;
    return sort.descending ? "descending" : "ascending";
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-5 pt-8 pb-12 sm:px-8">
      <header>
        <h1 className="text-3xl font-semibold">Video files</h1>
        <p className="mt-1 text-sm text-muted">
          Browse uploads and encodes across the library.
        </p>
      </header>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,24rem)_12rem_auto] sm:items-end">
        <label className="grid gap-1 text-sm font-medium">
          Search videos
          <Input
            type="search"
            placeholder="Anime, episode, label, or filename"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Filter by audio
          <Select
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          >
            <option value="">All languages</option>
            <VideoLanguageOptions />
          </Select>
        </label>
        {(query || language) && (
          <Button
            className="justify-self-start"
            variant="ghost"
            onClick={() => {
              setQuery("");
              setLanguage("");
            }}
          >
            Clear filters
          </Button>
        )}
      </div>
      {error && (
        <Alert variant="danger" role="alert">
          {toErrorMessage(error, "Failed to load video files")}
        </Alert>
      )}
      {isLoading && <p className="text-sm text-muted">Loading video files…</p>}
      <div role="status" className="text-sm text-muted">
        {data && `${results.length} of ${videos.length} video files`}
        {notice && <span className="ml-3 text-foreground">{notice}</span>}
      </div>
      {data && (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-raised/50 text-xs font-medium text-muted">
              <tr>
                <th scope="col" className="px-2 py-2 sm:px-4">
                  Episode
                </th>
                <th scope="col" className="hidden px-4 py-2 sm:table-cell">
                  Audio
                </th>
                <th scope="col" className="hidden px-4 py-2 md:table-cell">
                  Label
                </th>
                <th
                  scope="col"
                  aria-sort={sortDirection("sizeBytes")}
                  className="px-2 py-1 text-right sm:px-4"
                >
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => changeSort("sizeBytes")}
                  >
                    Size{" "}
                    <span aria-hidden="true">
                      {sort.column === "sizeBytes" &&
                        (sort.descending ? "↓" : "↑")}
                    </span>
                  </Button>
                </th>
                <th
                  scope="col"
                  aria-sort={sortDirection("createdAt")}
                  className="px-2 py-1 sm:px-4"
                >
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => changeSort("createdAt")}
                  >
                    Added{" "}
                    <span aria-hidden="true">
                      {sort.column === "createdAt" &&
                        (sort.descending ? "↓" : "↑")}
                    </span>
                  </Button>
                </th>
                <th scope="col" className="hidden px-4 py-2 lg:table-cell">
                  Encode
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {results.map((video) => {
                const expanded = video.id === expandedId;
                const panelId = `video-details-${video.id}`;
                return (
                  <Fragment key={video.id}>
                    <tr
                      className={
                        expanded ? "bg-raised/50" : "hover:bg-raised/30"
                      }
                    >
                      <th scope="row" className="p-0">
                        <button
                          type="button"
                          aria-expanded={expanded}
                          aria-controls={expanded ? panelId : undefined}
                          aria-label={`${expanded ? "Hide" : "Show"} details for ${video.episodeTitle}, ${animeLanguageLabels[video.audioLanguage]}, ${video.label ?? video.filename}, ${formatBytes(video.sizeBytes)}`}
                          className="flex w-full cursor-pointer items-center gap-2 px-2 py-2 text-left hover:text-primary sm:px-4"
                          onClick={() => {
                            setExpandedId(expanded ? undefined : video.id);
                            setNotice("");
                          }}
                        >
                          <span
                            aria-hidden="true"
                            className="w-3 shrink-0 text-muted"
                          >
                            {expanded ? "▾" : "▸"}
                          </span>
                          <span className="min-w-0 wrap-anywhere">
                            <span className="block font-semibold">
                              {video.episodeTitle}
                            </span>
                            <span className="block text-xs font-normal text-muted">
                              {video.animeTitle} · S{video.seasonNumber} E
                              {video.episodeNumber}
                            </span>
                            <span className="block text-xs font-normal text-muted md:hidden">
                              <span className="sm:hidden">
                                {animeLanguageLabels[video.audioLanguage]}
                                {video.label ? " · " : ""}
                              </span>
                              {video.label}
                            </span>
                          </span>
                        </button>
                      </th>
                      <td className="hidden px-4 py-2 sm:table-cell">
                        {animeLanguageLabels[video.audioLanguage]}
                      </td>
                      <td className="hidden max-w-56 px-4 py-2 wrap-anywhere md:table-cell">
                        {video.label ?? "—"}
                      </td>
                      <td className="px-2 py-2 text-right whitespace-nowrap tabular-nums sm:px-4">
                        {formatBytes(video.sizeBytes)}
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap sm:px-4">
                        <time
                          dateTime={video.createdAt.toISOString()}
                          title={formatDate(video.createdAt)}
                        >
                          <span className="sm:hidden">
                            {video.createdAt.toLocaleDateString()}
                          </span>
                          <span className="hidden sm:inline">
                            {formatDate(video.createdAt)}
                          </span>
                        </time>
                      </td>
                      <td className="hidden px-4 py-2 whitespace-nowrap text-muted lg:table-cell">
                        {encodeStatus(video)}
                      </td>
                    </tr>
                    {expanded && (
                      <tr id={panelId} className="bg-background/50">
                        <td colSpan={6} className="p-4">
                          <VideoDetails
                            video={video}
                            videos={videos}
                            onChanged={async (message) => {
                              setNotice(message);
                              await mutate();
                            }}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {results.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted">
                    {videos.length
                      ? "No video files match your filters."
                      : "No video files yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

function VideoDetails({
  video,
  videos,
  onChanged,
}: {
  video: AdminEpisodeVideo;
  videos: AdminEpisodeVideo[];
  onChanged: (message: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState<UpdateEpisodeVideoRequest>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const params = { episodeId: video.episodeId, videoId: video.id };
  const job = video.encodeJob;
  const encoding = job?.status === "queued";
  const already720p = video.label?.trim().toLowerCase() === "720p";

  async function runAction(
    action: () => Promise<unknown>,
    message: string,
    failure: string,
  ) {
    setBusy(true);
    setError("");
    try {
      await action();
      await onChanged(message);
    } catch (error) {
      setError(toErrorMessage(error, failure));
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runAction(
      async () => {
        await catalogApi.updateEpisodeVideo({
          params,
          body: {
            ...draft,
            label:
              draft.label === undefined
                ? undefined
                : draft.label?.trim() || null,
          },
        });
        setDraft({});
      },
      "Video details saved.",
      "Failed to save video details",
    );
  }

  function remove() {
    const remaining = videos.filter(
      (other) => other.id !== video.id && other.episodeId === video.episodeId,
    );
    const confirmLastForEpisode = !remaining.length;
    const confirmLastForLanguage = !remaining.some(
      (other) => other.audioLanguage === video.audioLanguage,
    );
    const languageName = animeLanguageLabels[video.audioLanguage];
    const consequence = confirmLastForEpisode
      ? " This is the last file for the episode; viewers will no longer be able to play it."
      : confirmLastForLanguage
        ? ` This removes the last ${languageName} option for the episode.`
        : "";
    if (
      !window.confirm(
        `Remove ${video.episodeTitle} · ${languageName} · ${video.label ?? video.filename}?${consequence}`,
      )
    )
      return;
    void runAction(
      () =>
        catalogApi.removeEpisodeVideo({
          params,
          body: { confirmLastForEpisode, confirmLastForLanguage },
        }),
      "Video removed.",
      "Failed to remove the video",
    );
  }

  return (
    <section
      aria-label={`Video details for ${video.episodeTitle}`}
      className="grid max-w-5xl gap-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"
    >
      <VideoPlayer videoUrl={video.url} subtitles={[]} skipRanges={[]} />
      <div className="min-w-0 space-y-3">
        <div>
          <Link
            to="/admin/episodes/$episodeId"
            params={{ episodeId: video.episodeId }}
            className="font-semibold hover:text-primary"
          >
            {video.episodeTitle} ↗
          </Link>
          <p className="text-xs wrap-anywhere text-muted">{video.filename}</p>
        </div>
        <form onSubmit={save}>
          <fieldset disabled={busy} className="space-y-3">
            <label className="grid gap-1 text-sm font-medium">
              Audio language
              <Select
                value={draft.audioLanguage ?? video.audioLanguage}
                onChange={(event) => {
                  const audioLanguage = event.target.value as AnimeLanguage;
                  setDraft((current) => ({ ...current, audioLanguage }));
                }}
              >
                <VideoLanguageOptions />
              </Select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Video label
              <Input
                value={
                  (draft.label === undefined ? video.label : draft.label) ?? ""
                }
                onChange={(event) => {
                  const label = event.target.value;
                  setDraft((current) => ({ ...current, label }));
                }}
              />
            </label>
            <Button
              size="sm"
              type="submit"
              disabled={
                draft.audioLanguage === undefined && draft.label === undefined
              }
            >
              Save details
            </Button>
          </fieldset>
        </form>
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          <Button
            size="sm"
            variant="outline"
            disabled={busy || encoding || already720p || !!job?.outputVideoId}
            onClick={() =>
              void runAction(
                () =>
                  catalogApi.encodeEpisodeVideo({
                    params,
                    body: { preset: "720p" },
                  }),
                "720p encode queued.",
                "Failed to queue the encode",
              )
            }
          >
            {already720p
              ? "Already 720p"
              : job?.status === "failed"
                ? "Retry 720p"
                : "Encode 720p"}
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={busy || encoding}
            onClick={remove}
          >
            Remove
          </Button>
        </div>
        {error && (
          <Alert variant="danger" role="alert">
            {error}
          </Alert>
        )}
        {job && (
          <p className="text-xs text-muted lg:hidden">{encodeStatus(video)}</p>
        )}
        {job?.error && <p className="text-xs text-muted">{job.error}</p>}
      </div>
    </section>
  );
}

function VideoLanguageOptions() {
  return Object.entries(animeLanguageLabels).map(([code, label]) => (
    <option key={code} value={code}>
      {label} ({code.toUpperCase()})
    </option>
  ));
}

function encodeStatus(video: AdminEpisodeVideo): string {
  const job = video.encodeJob;
  if (job?.status === "queued") return "Queued / encoding";
  if (job?.status === "failed") return "Failed";
  return job?.outputVideoId ? "720p ready" : "—";
}
