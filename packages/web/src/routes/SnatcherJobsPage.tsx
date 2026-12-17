import type { SnatchJobStatus } from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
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

type Filter = "all" | "active" | "completed" | "failed";

export function SnatcherJobsPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const {
    data,
    error,
    isLoading,
  } = useLoading("snatcher:jobs", () => snatcherApi.listJobs(), {
    refreshInterval: 4000,
  });
  const { data: catalog } = useLoading("catalog", () => catalogApi.list());
  const { data: status } = useLoading("snatcher:status", () =>
    snatcherApi.status(),
  );
  const jobs = data?.jobs ?? [];
  const visible = jobs.filter((job) => filterMatches(job.status, filter));

  return (
    <main className="mx-auto w-full min-w-0 max-w-5xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-widest text-primary uppercase">
            Snatcher
          </p>
          <h1 className="mt-1 text-3xl font-semibold">Jobs</h1>
          <p className="mt-2 text-sm text-muted">
            Track Nyaa releases through download, publishing and seeding.
          </p>
        </div>
        {status?.state !== "disabled" && (
          <Link to="/snatcher/new" className={buttonClasses("primary", "sm")}>
            New snatch
          </Link>
        )}
      </div>

      {status?.state === "unavailable" && (
        <Alert variant="warning" className="mt-5" role="alert">
          The Snatcher service is unavailable. Showing the latest saved job
          states.
        </Alert>
      )}
      {error && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(error, "Failed to load snatch jobs")}
        </Alert>
      )}

      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Job filters">
        {(
          [
            ["all", "All"],
            ["active", "Active"],
            ["completed", "Completed"],
            ["failed", "Failed"],
          ] as Array<[Filter, string]>
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            aria-pressed={filter === value}
            className={buttonClasses(
              filter === value ? "secondary" : "ghost",
              "sm",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading && <p className="mt-5 text-sm text-muted">Loading jobs…</p>}
      {!isLoading && !error && visible.length === 0 && (
        <Alert className="mt-5">
          {jobs.length === 0
            ? "No snatch jobs yet."
            : "No jobs match this filter."}
        </Alert>
      )}

      <ul className="mt-5 space-y-3">
        {visible.map((job) => {
          const published = job.assignments.filter(
            (assignment) => assignment.status === "published",
          ).length;
          const percent =
            job.sizeBytes > 0
              ? Math.min(1, job.downloadedBytes / job.sizeBytes)
              : 0;
          const showProgress =
            job.status === "downloading" ||
            job.status === "processing" ||
            job.status === "publishing";
          return (
            <li key={job.id}>
              <Link
                to="/snatcher/jobs/$jobId"
                params={{ jobId: job.id }}
                className="block rounded-xl border border-line bg-surface p-4 transition-colors hover:border-primary/50 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-semibold wrap-anywhere">
                      {job.releaseTitle}
                    </h2>
                    <p className="mt-1 text-sm text-muted">
                      {describeTarget(job.target, catalog?.anime)} · Release{" "}
                      {job.releaseId}
                    </p>
                  </div>
                  <Badge variant={snatchStatusVariant(job.status)}>
                    {snatchStatusLabel(job.status)}
                  </Badge>
                </div>
                {showProgress && (
                  <div className="mt-3">
                    <progress
                      className="h-2 w-full accent-primary"
                      value={percent}
                      max={1}
                      aria-label="Download progress"
                    />
                    <p className="mt-1 text-xs text-muted">
                      {formatPercent(percent)} ·{" "}
                      {formatBytes(job.downloadedBytes)} /{" "}
                      {formatBytes(job.sizeBytes)}
                    </p>
                  </div>
                )}
                {job.status === "published" && (
                  <p className="mt-3 text-sm text-success">
                    {published} of {job.assignments.length} episodes published ·{" "}
                    {formatDate(job.updatedAt)}
                  </p>
                )}
                {job.error && (
                  <p className="mt-3 text-sm text-danger">{job.error}</p>
                )}
                {!showProgress && job.status !== "published" && !job.error && (
                  <p className="mt-3 text-xs text-muted">
                    Updated {formatDate(job.updatedAt)}
                  </p>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

function filterMatches(status: SnatchJobStatus, filter: Filter): boolean {
  if (filter === "all") return true;
  if (filter === "active") return isActiveJob(status);
  if (filter === "completed") return status === "published";
  return status === "failed" || status === "cancelled";
}
