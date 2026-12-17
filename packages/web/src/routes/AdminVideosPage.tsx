import type { AdminEpisodeVideo, Uuid } from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { VideoPlayer } from "@/components/VideoPlayer";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi } from "@/lib/apis";
import { formatBytes, formatDate } from "@/lib/format";
import { toErrorMessage } from "@/lib/media";

type SortColumn = "createdAt" | "sizeBytes";

export function AdminVideosPage() {
  const { data, error, isLoading, reload } = useLoading(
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
  const [busy, setBusy] = useState<Uuid>();
  const [actionError, setActionError] = useState<string>();
  const [previewId, setPreviewId] = useState<Uuid>();
  const videos = data?.videos ?? [];
  const ordered = [...videos].sort((a, b) => {
    const difference =
      sort.column === "sizeBytes"
        ? a.sizeBytes - b.sizeBytes
        : a.createdAt.getTime() - b.createdAt.getTime();
    return sort.descending ? -difference : difference;
  });
  const preview = videos.find(({ id }) => id === previewId);

  function changeSort(column: SortColumn) {
    setSort((current) => ({
      column,
      descending: current.column !== column || !current.descending,
    }));
  }

  async function encode(video: AdminEpisodeVideo) {
    setBusy(video.id);
    setActionError(undefined);
    try {
      await catalogApi.encodeEpisodeVideo({
        params: { episodeId: video.episodeId, videoId: video.id },
        body: { preset: "720p" },
      });
      await reload();
    } catch (error) {
      setActionError(toErrorMessage(error, "Failed to queue the encode"));
    } finally {
      setBusy(undefined);
    }
  }

  async function remove(video: AdminEpisodeVideo) {
    const remaining = videos.filter(
      (other) => other.id !== video.id && other.episodeId === video.episodeId,
    );
    const confirmLastForEpisode = !remaining.length;
    const confirmLastForLanguage = !remaining.some(
      (other) => other.audioLanguage === video.audioLanguage,
    );
    const consequence = confirmLastForEpisode
      ? " This is the last file for the episode; viewers will no longer be able to play it."
      : confirmLastForLanguage
        ? ` This removes the last ${video.audioLanguage} option for the episode.`
        : "";
    if (
      !window.confirm(
        `Remove ${video.episodeTitle} ${video.audioLanguage}${video.label ? ` (${video.label})` : ""} · ${formatBytes(video.sizeBytes)}?${consequence}`,
      )
    )
      return;
    setBusy(video.id);
    setActionError(undefined);
    try {
      await catalogApi.removeEpisodeVideo({
        params: { episodeId: video.episodeId, videoId: video.id },
        body: { confirmLastForLanguage, confirmLastForEpisode },
      });
      await reload();
    } catch (error) {
      setActionError(toErrorMessage(error, "Failed to remove the video"));
    } finally {
      setBusy(undefined);
    }
  }

  function sortDirection(column: SortColumn) {
    if (sort.column !== column) return "none";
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
      {error && (
        <Alert variant="danger" role="alert">
          {toErrorMessage(error, "Failed to load video files")}
        </Alert>
      )}
      {actionError && (
        <Alert variant="danger" role="alert">
          {actionError}
        </Alert>
      )}
      {isLoading && <p className="text-sm text-muted">Loading video files…</p>}
      {data && !videos.length && (
        <p className="text-sm text-muted">No video files yet.</p>
      )}
      {preview && (
        <section className="max-w-3xl space-y-3" aria-label="Video preview">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">
              {preview.episodeTitle} · {preview.audioLanguage} ·{" "}
              {preview.label ?? formatBytes(preview.sizeBytes)}
            </h2>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setPreviewId(undefined)}
            >
              Close preview
            </Button>
          </div>
          <VideoPlayer
            key={preview.id}
            videoUrl={preview.url}
            subtitles={[]}
            skipRanges={[]}
          />
        </section>
      )}
      {videos.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Episode
                </th>
                <th scope="col" className="px-4 py-3">
                  Audio
                </th>
                <th scope="col" className="px-4 py-3">
                  Label
                </th>
                <th
                  scope="col"
                  aria-sort={sortDirection("sizeBytes")}
                  className="px-4 py-3"
                >
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => changeSort("sizeBytes")}
                  >
                    Size{" "}
                    {sort.column === "sizeBytes" &&
                      (sort.descending ? "↓" : "↑")}
                  </Button>
                </th>
                <th
                  scope="col"
                  aria-sort={sortDirection("createdAt")}
                  className="px-4 py-3"
                >
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => changeSort("createdAt")}
                  >
                    Added{" "}
                    {sort.column === "createdAt" &&
                      (sort.descending ? "↓" : "↑")}
                  </Button>
                </th>
                <th scope="col" className="px-4 py-3">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {ordered.map((video) => {
                const job = video.encodeJob;
                const encoding = job?.status === "queued";
                return (
                  <tr key={video.id}>
                    <td className="px-4 py-3">
                      <Link
                        to="/admin/episodes/$episodeId"
                        params={{ episodeId: video.episodeId }}
                        className="font-semibold hover:text-primary"
                      >
                        {video.episodeTitle}
                      </Link>
                      <div className="text-xs text-muted">
                        {video.animeTitle} · S{video.seasonNumber} E
                        {video.episodeNumber}
                      </div>
                    </td>
                    <td className="px-4 py-3">{video.audioLanguage}</td>
                    <td className="px-4 py-3">{video.label ?? "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatBytes(video.sizeBytes)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDate(video.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setPreviewId(video.id)}
                        >
                          Preview
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={!!busy || encoding || !!job?.outputVideoId}
                          onClick={() => void encode(video)}
                        >
                          {encoding
                            ? "720p queued / encoding"
                            : job?.outputVideoId
                              ? "720p ready"
                              : job?.status === "failed"
                                ? "Retry 720p"
                                : "Encode 720p"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={!!busy || encoding}
                          onClick={() => void remove(video)}
                        >
                          Remove
                        </Button>
                      </div>
                      {job?.error && (
                        <p className="mt-1 text-xs text-muted">{job.error}</p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
