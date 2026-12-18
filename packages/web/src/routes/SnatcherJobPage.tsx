import { uuidFromString } from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi, snatcherApi } from "@/lib/apis";
import { formatBytes, formatDate, formatPercent } from "@/lib/format";
import { toErrorMessage } from "@/lib/media";
import {
  describeTarget,
  isActiveJob,
  seasonDestinationLabel,
  snatchStatusLabel,
  snatchStatusVariant,
} from "@/lib/snatch";

export function SnatcherJobPage({ jobId }: { jobId: string }) {
  const parsedId = tryUuid(jobId);
  const [working, setWorking] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const {
    data: job,
    error,
    isLoading,
    reload,
  } = useLoading(
    `snatcher:job:${jobId}`,
    async () => {
      if (!parsedId) throw new Error("Invalid job link");
      return snatcherApi.getJob({ params: { jobId: parsedId } });
    },
    { refreshInterval: 3000 },
  );
  const { data: catalog } = useLoading("catalog", () => catalogApi.list());

  const runAction = async (action: () => Promise<unknown>) => {
    if (working) return;
    setWorking(true);
    setActionError(null);
    try {
      await action();
      await reload();
    } catch (err) {
      setActionError(toErrorMessage(err, "Failed to update the job"));
    } finally {
      setWorking(false);
    }
  };

  const percent =
    job && job.sizeBytes > 0
      ? Math.min(1, job.downloadedBytes / job.sizeBytes)
      : 0;

  return (
    <main className="mx-auto w-full min-w-0 max-w-4xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
      <Link to="/jobs" className="text-sm text-muted hover:text-foreground">
        ← Back to jobs
      </Link>

      {error && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(error, "Failed to load the snatch job")}
        </Alert>
      )}
      {isLoading && <p className="mt-5 text-sm text-muted">Loading job…</p>}

      {job && (
        <div className="mt-5 space-y-5">
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs tracking-widest text-primary uppercase">
                  Snatch job
                </p>
                <h1 className="mt-1 text-2xl font-semibold wrap-anywhere">
                  {job.releaseTitle}
                </h1>
                <p className="mt-1 text-sm text-muted">
                  {describeTarget(job.target, catalog?.anime)}
                </p>
              </div>
              <Badge variant={snatchStatusVariant(job.status)}>
                {snatchStatusLabel(job.status)}
              </Badge>
            </div>

            {isActiveJob(job.status) && (
              <div className="mt-4">
                <progress
                  className="h-2 w-full accent-primary"
                  value={percent}
                  max={1}
                  aria-label="Job download progress"
                />
                <p className="mt-1 text-xs text-muted">
                  {formatPercent(percent)} · {formatBytes(job.downloadedBytes)}{" "}
                  / {formatBytes(job.sizeBytes)}
                </p>
              </div>
            )}
            {job.error && (
              <Alert variant="danger" className="mt-4" role="alert">
                {job.error}
              </Alert>
            )}
            {actionError && (
              <Alert variant="danger" className="mt-4" role="alert">
                {actionError}
              </Alert>
            )}

            <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">Nyaa release</dt>
                <dd className="mt-0.5">
                  <a
                    href={`https://nyaa.si/view/${job.releaseId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary underline"
                  >
                    View release {job.releaseId} ↗
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Torrent size</dt>
                <dd className="mt-0.5">{formatBytes(job.sizeBytes)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Created</dt>
                <dd className="mt-0.5">{formatDate(job.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Updated</dt>
                <dd className="mt-0.5">{formatDate(job.updatedAt)}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted">Info hash</dt>
                <dd className="mt-0.5 font-mono text-xs break-all">
                  {job.infoHash}
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex flex-wrap gap-2">
              {job.status === "failed" && (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={working}
                  onClick={() =>
                    void runAction(() =>
                      snatcherApi.retryJob({
                        params: { jobId: job.id },
                      }),
                    )
                  }
                >
                  {working ? "Working…" : "Retry failed steps"}
                </Button>
              )}
              {job.status !== "published" && job.status !== "cancelled" && (
                <Button
                  variant="danger"
                  size="sm"
                  disabled={working}
                  onClick={() => {
                    if (
                      typeof window !== "undefined" &&
                      !window.confirm(
                        "Cancel this job? Published episodes and downloaded torrent files will not be removed.",
                      )
                    ) {
                      return;
                    }
                    void runAction(() =>
                      snatcherApi.cancelJob({
                        params: { jobId: job.id },
                      }),
                    );
                  }}
                >
                  Cancel job
                </Button>
              )}
              <Link
                to="/snatcher/seeding"
                className={buttonClasses("ghost", "sm")}
              >
                Seeding
              </Link>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold" id="episode-assignments">
              Episode assignments
            </h2>
            <div className="overflow-x-auto rounded-xl border border-line bg-surface">
              <table
                className="w-full min-w-[36rem] text-left text-sm"
                aria-labelledby="episode-assignments"
              >
                <thead className="border-b border-line bg-raised/50 text-xs font-medium text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-2">
                      File
                    </th>
                    <th scope="col" className="px-4 py-2">
                      Destination
                    </th>
                    <th scope="col" className="px-4 py-2">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {job.assignments.map((assignment) => {
                    const destination = `${seasonDestinationLabel(assignment.seasonId, catalog?.anime)} · Episode ${assignment.episodeNumber}`;
                    return (
                      <tr key={assignment.fileIndex}>
                        <th
                          scope="row"
                          className="max-w-80 px-4 py-2 text-xs font-normal wrap-anywhere"
                        >
                          {assignment.relativePath}
                          {assignment.error && (
                            <p className="mt-1 text-danger">
                              {assignment.error}
                            </p>
                          )}
                        </th>
                        <td className="px-4 py-2">
                          {assignment.episodeId ? (
                            <Link
                              to="/episodes/$episodeId"
                              params={{ episodeId: assignment.episodeId }}
                              className="text-primary underline"
                            >
                              {destination}
                            </Link>
                          ) : (
                            destination
                          )}
                        </td>
                        <td className="px-4 py-2">
                          <Badge
                            variant={
                              assignment.status === "published"
                                ? "success"
                                : assignment.status === "failed"
                                  ? "danger"
                                  : assignment.status === "processing"
                                    ? "accent"
                                    : "neutral"
                            }
                          >
                            {assignment.status}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function tryUuid(value: string) {
  try {
    return uuidFromString(value);
  } catch {
    return null;
  }
}
