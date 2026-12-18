import type { AdminEncodeVideoJob, Uuid } from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Input } from "@/components/ui/Inputs";
import { Select } from "@/components/ui/Select";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi, snatcherApi } from "@/lib/apis";
import { formatBytes, formatDate, formatPercent } from "@/lib/format";
import { toErrorMessage } from "@/lib/media";
import {
  describeTarget,
  isActiveJob,
  snatchStatusLabel,
  snatchStatusVariant,
} from "@/lib/snatch";

export function JobsPage() {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [newestFirst, setNewestFirst] = useState(true);
  const [expandedId, setExpandedId] = useState<Uuid>();
  const snatches = useLoading("snatcher:jobs", () => snatcherApi.listJobs(), {
    refreshInterval: 4_000,
  });
  const encodes = useLoading(
    "encode:jobs",
    () => catalogApi.listEncodeVideoJobs(),
    {
      refreshInterval: 4_000,
    },
  );
  const { data: catalog } = useLoading("catalog", () => catalogApi.list());
  const { data: snatcher } = useLoading("snatcher:status", () =>
    snatcherApi.status(),
  );

  const snatchRows = (snatches.data?.jobs ?? []).map((job) => {
    const active = isActiveJob(job.status);
    const progress =
      job.sizeBytes > 0 ? Math.min(1, job.downloadedBytes / job.sizeBytes) : 0;
    return {
      kind: "snatch" as const,
      job,
      title: job.releaseTitle,
      description: `${describeTarget(job.target, catalog?.anime)} · Release ${job.releaseId}`,
      statusLabel: snatchStatusLabel(job.status),
      variant: snatchStatusVariant(job.status),
      group: active
        ? "active"
        : job.status === "published"
          ? "completed"
          : job.status,
      progress:
        job.status === "downloading"
          ? `${formatPercent(progress)} · ${formatBytes(job.downloadedBytes)} / ${formatBytes(job.sizeBytes)}`
          : job.status === "published"
            ? `${job.assignments.filter((item) => item.status === "published").length}/${job.assignments.length} published`
            : "—",
    };
  });
  const encodeRows = (encodes.data?.jobs ?? []).map((job) => ({
    kind: "encode" as const,
    job,
    title: job.episodeTitle,
    description: `${job.animeTitle} · S${job.seasonNumber} E${job.episodeNumber} · ${job.preset}`,
    statusLabel:
      job.status === "queued"
        ? "Queued / encoding"
        : job.status === "completed"
          ? "Completed"
          : "Failed",
    variant:
      job.status === "queued"
        ? ("accent" as const)
        : job.status === "completed"
          ? ("success" as const)
          : ("danger" as const),
    group: job.status === "queued" ? "active" : job.status,
    progress:
      job.status === "completed"
        ? job.outputVideoId
          ? "Output ready"
          : "Output removed"
        : "—",
  }));
  const jobs = [...snatchRows, ...encodeRows];
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const visible = jobs
    .filter((row) => {
      if ((type && row.kind !== type) || (status && row.group !== status))
        return false;
      const filename = row.kind === "encode" ? row.job.inputFilename : "";
      const text =
        `${row.title} ${row.description} ${filename ?? ""}`.toLowerCase();
      return terms.every((term) => text.includes(term));
    })
    .sort((a, b) => {
      const difference = a.job.createdAt.getTime() - b.job.createdAt.getTime();
      return newestFirst ? -difference : difference;
    });
  const loading = snatches.isLoading || encodes.isLoading;

  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-5 pt-8 pb-12 sm:px-8">
      <header>
        <h1 className="text-3xl font-semibold">Jobs</h1>
        <p className="mt-1 text-sm text-muted">
          Track snatches and video encodes across the library.
        </p>
      </header>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,24rem)_10rem_10rem]">
        <label className="grid gap-1 text-sm font-medium">
          Search jobs
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Release, anime, episode, or filename"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Type
          <Select
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="">All types</option>
            <option value="snatch">Snatch</option>
            <option value="encode">Encode</option>
          </Select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Status
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </label>
      </div>
      {snatcher?.state === "unavailable" && (
        <Alert variant="warning" role="alert">
          Snatcher is unavailable. Showing the latest saved snatch states.
        </Alert>
      )}
      {snatches.error && (
        <Alert variant="danger" role="alert">
          {toErrorMessage(snatches.error, "Failed to load snatch jobs")}
        </Alert>
      )}
      {encodes.error && (
        <Alert variant="danger" role="alert">
          {toErrorMessage(encodes.error, "Failed to load encode jobs")}
        </Alert>
      )}
      <p className="text-sm text-muted" role="status">
        {loading ? "Loading jobs…" : `${visible.length} of ${jobs.length} jobs`}
      </p>
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[42rem] text-left text-sm">
          <thead className="border-b border-line bg-raised/50 text-xs font-medium text-muted">
            <tr>
              <th scope="col" className="px-4 py-2">
                Job
              </th>
              <th scope="col" className="px-4 py-2">
                Type
              </th>
              <th scope="col" className="px-4 py-2">
                Status
              </th>
              <th scope="col" className="px-4 py-2">
                Progress
              </th>
              <th
                scope="col"
                aria-sort={newestFirst ? "descending" : "ascending"}
                className="px-4 py-1"
              >
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setNewestFirst(!newestFirst)}
                >
                  Created{" "}
                  <span aria-hidden="true">{newestFirst ? "↓" : "↑"}</span>
                </Button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((row) => {
              const { job } = row;
              const expanded = row.kind === "encode" && expandedId === job.id;
              const panelId = `encode-details-${job.id}`;
              return (
                <Fragment key={`${row.kind}:${job.id}`}>
                  <tr
                    className={expanded ? "bg-raised/50" : "hover:bg-raised/30"}
                  >
                    <th scope="row" className="max-w-96 px-4 py-2">
                      {row.kind === "snatch" ? (
                        <Link
                          to="/jobs/$jobId"
                          params={{ jobId: job.id }}
                          className="font-semibold wrap-anywhere hover:text-primary"
                        >
                          {row.title}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          aria-expanded={expanded}
                          aria-controls={expanded ? panelId : undefined}
                          className="cursor-pointer text-left font-semibold wrap-anywhere hover:text-primary"
                          onClick={() =>
                            setExpandedId(expanded ? undefined : job.id)
                          }
                        >
                          <span className="mr-2 text-muted" aria-hidden="true">
                            {expanded ? "▾" : "▸"}
                          </span>
                          {row.title}
                        </button>
                      )}
                      <p className="mt-0.5 text-xs font-normal text-muted">
                        {row.description}
                      </p>
                      {row.kind === "snatch" && job.error && (
                        <p className="mt-1 text-xs font-normal wrap-anywhere text-danger">
                          {job.error}
                        </p>
                      )}
                    </th>
                    <td className="px-4 py-2">
                      {row.kind === "snatch" ? "Snatch" : "Encode"}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <Badge variant={row.variant}>{row.statusLabel}</Badge>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap tabular-nums">
                      {row.progress}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <time dateTime={job.createdAt.toISOString()}>
                        {formatDate(job.createdAt)}
                      </time>
                    </td>
                  </tr>
                  {row.kind === "encode" && expanded && (
                    <tr id={panelId} className="bg-background/50">
                      <td colSpan={5} className="px-4 py-3">
                        <EncodeJobDetails
                          job={row.job}
                          refresh={encodes.mutate}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {!loading && visible.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted">
                  {jobs.length
                    ? "No jobs match your filters."
                    : snatches.error || encodes.error
                      ? "No jobs available to display."
                      : "No jobs yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}

function EncodeJobDetails({
  job,
  refresh,
}: {
  job: AdminEncodeVideoJob;
  refresh: () => Promise<unknown>;
}) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const { data: episode } = useLoading(`episode:${job.episodeId}`, () =>
    catalogApi.getEpisode({ params: { episodeId: job.episodeId } }),
  );
  const source = episode?.videos.find((video) => video.id === job.inputVideoId);
  const alreadyAtPreset = source?.label?.trim().toLowerCase() === job.preset;

  async function runAction(
    action: () => Promise<unknown>,
    errorMessage: string,
  ) {
    setWorking(true);
    setError("");
    try {
      await action();
      await refresh();
    } catch (error) {
      setError(toErrorMessage(error, errorMessage));
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm wrap-anywhere">
        <span className="text-muted">Input: </span>
        {job.inputFilename ?? "Source file removed"}
      </p>
      {(error || job.error) && (
        <p className="text-sm wrap-anywhere text-danger" role="alert">
          {error || job.error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/admin/episodes/$episodeId"
          params={{ episodeId: job.episodeId }}
          className={buttonClasses("ghost", "sm")}
        >
          Manage episode
        </Link>
        {job.status === "queued" && (
          <Button
            size="sm"
            variant="danger"
            disabled={working}
            onClick={() => {
              if (!window.confirm("Cancel this encode and remove it from Jobs?")) {
                return;
              }
              void runAction(
                () =>
                  catalogApi.cancelEncodeVideoJob({ params: { jobId: job.id } }),
                "Failed to cancel the encode",
              );
            }}
          >
            {working ? "Cancelling…" : "Cancel encode"}
          </Button>
        )}
        {job.status === "failed" && job.inputFilename && (
          <Button
            size="sm"
            variant="outline"
            disabled={working || !source || alreadyAtPreset}
            onClick={() =>
              void runAction(
                () =>
                  catalogApi.encodeEpisodeVideo({
                    params: { episodeId: job.episodeId, videoId: job.inputVideoId },
                    body: { preset: job.preset },
                  }),
                "Failed to retry the encode",
              )
            }
          >
            {alreadyAtPreset ? `Already ${job.preset}` : "Retry encode"}
          </Button>
        )}
      </div>
    </div>
  );
}
