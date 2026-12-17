import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useLoading } from "@/hooks/useLoading";
import { snatcherApi } from "@/lib/apis";
import { formatBytes, formatPercent, formatSpeed } from "@/lib/format";
import { toErrorMessage } from "@/lib/media";
import { torrentStateLabel, torrentStateVariant } from "@/lib/snatch";

export function SnatcherSeedingPage() {
  const {
    data,
    error,
    isLoading,
    reload,
  } = useLoading("snatcher:torrents", () => snatcherApi.listTorrents(), {
    refreshInterval: 3000,
  });
  const { data: jobsData } = useLoading(
    "snatcher:jobs",
    () => snatcherApi.listJobs(),
    { refreshInterval: 4000 },
  );
  const [workingHash, setWorkingHash] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const torrents = data?.torrents ?? [];
  const jobs = jobsData?.jobs ?? [];
  const active = torrents.filter(
    (torrent) => torrent.state === "seeding" || torrent.state === "downloading",
  ).length;
  const totalSize = torrents.reduce(
    (total, torrent) => total + torrent.sizeBytes,
    0,
  );
  const uploadSpeed = torrents.reduce(
    (total, torrent) => total + torrent.uploadSpeed,
    0,
  );

  const runAction = async (
    infoHash: string,
    action: () => Promise<unknown>,
  ) => {
    if (workingHash) return;
    setWorkingHash(infoHash);
    setActionError(null);
    try {
      await action();
      await reload();
    } catch (err) {
      setActionError(toErrorMessage(err, "Failed to update seeding"));
    } finally {
      setWorkingHash(null);
    }
  };

  return (
    <main className="mx-auto w-full min-w-0 max-w-5xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
      <div>
        <p className="text-xs tracking-widest text-primary uppercase">
          Snatcher
        </p>
        <h1 className="mt-1 text-3xl font-semibold">Seeding</h1>
        <p className="mt-2 text-sm text-muted">
          Completed torrents stay available for seeding until you stop them.
        </p>
      </div>

      {error && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(error, "Failed to load seeding torrents")}
        </Alert>
      )}
      {actionError && (
        <Alert variant="danger" className="mt-5" role="alert">
          {actionError}
        </Alert>
      )}
      {isLoading && <p className="mt-5 text-sm text-muted">Loading torrents…</p>}

      {!isLoading && !error && (
        <div className="mt-5 flex flex-wrap gap-2 text-xs text-muted">
          <Badge>{torrents.length} torrents</Badge>
          <Badge variant="success">{active} active</Badge>
          <Badge>{formatBytes(totalSize)} stored</Badge>
          <Badge>{formatSpeed(uploadSpeed)} upload</Badge>
        </div>
      )}

      {!isLoading && !error && torrents.length === 0 && (
        <Alert className="mt-5">No torrents have been fetched yet.</Alert>
      )}

      <ul className="mt-5 space-y-3">
        {torrents.map((torrent) => {
          const relatedJobs = jobs.filter(
            (job) => job.infoHash === torrent.infoHash,
          );
          const percent =
            torrent.sizeBytes > 0
              ? Math.min(1, torrent.downloadedBytes / torrent.sizeBytes)
              : 0;
          const working = workingHash === torrent.infoHash;
          const finished = torrent.downloadedBytes >= torrent.sizeBytes;
          return (
            <li
              key={torrent.infoHash}
              className="rounded-xl border border-line bg-surface p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-semibold wrap-anywhere">
                    {torrent.title}
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Release{" "}
                    <a
                      href={`https://nyaa.si/view/${torrent.releaseId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline"
                    >
                      {torrent.releaseId} ↗
                    </a>{" "}
                    · {formatBytes(torrent.sizeBytes)}
                  </p>
                </div>
                <Badge variant={torrentStateVariant(torrent.state)}>
                  {torrentStateLabel(torrent.state)}
                </Badge>
              </div>

              {!finished && torrent.state !== "stopped" && (
                <div className="mt-3">
                  <progress
                    className="h-2 w-full accent-primary"
                    value={percent}
                    max={1}
                    aria-label="Torrent download progress"
                  />
                  <p className="mt-1 text-xs text-muted">
                    {formatPercent(percent)} ·{" "}
                    {formatBytes(torrent.downloadedBytes)} /{" "}
                    {formatBytes(torrent.sizeBytes)}
                  </p>
                </div>
              )}

              {torrent.error && (
                <p className="mt-3 text-sm text-danger">{torrent.error}</p>
              )}

              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted">Downloaded</dt>
                  <dd className="mt-0.5">
                    {formatBytes(torrent.downloadedBytes)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Uploaded</dt>
                  <dd className="mt-0.5">
                    {formatBytes(torrent.uploadedBytes)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Ratio</dt>
                  <dd className="mt-0.5">{torrent.ratio.toFixed(2)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Peers / speed</dt>
                  <dd className="mt-0.5">
                    {torrent.peers} · {formatSpeed(torrent.uploadSpeed)}
                  </dd>
                </div>
              </dl>

              {relatedJobs.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span>Jobs:</span>
                  {relatedJobs.map((job) => (
                    <Link
                      key={job.id}
                      to="/snatcher/jobs/$jobId"
                      params={{ jobId: job.id }}
                      className="rounded-md border border-line bg-background/40 px-2 py-1 text-foreground hover:border-primary/50"
                    >
                      {job.releaseTitle} · {job.status}
                    </Link>
                  ))}
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                {torrent.state === "paused" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={working}
                    onClick={() =>
                      void runAction(torrent.infoHash, () =>
                        snatcherApi.resumeTorrent({
                          params: { infoHash: torrent.infoHash },
                        }),
                      )
                    }
                  >
                    Resume
                  </Button>
                )}
                {(torrent.state === "seeding" ||
                  torrent.state === "downloading" ||
                  torrent.state === "checking") && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={working}
                    onClick={() =>
                      void runAction(torrent.infoHash, () =>
                        snatcherApi.pauseTorrent({
                          params: { infoHash: torrent.infoHash },
                        }),
                      )
                    }
                  >
                    Pause
                  </Button>
                )}
                {torrent.state !== "stopped" && (
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={working}
                    onClick={() => {
                      if (
                        typeof window !== "undefined" &&
                        !window.confirm(
                          "Stop seeding this torrent? Downloaded files and published episodes will remain in the library.",
                        )
                      ) {
                        return;
                      }
                      void runAction(torrent.infoHash, () =>
                        snatcherApi.stopTorrent({
                          params: { infoHash: torrent.infoHash },
                        }),
                      );
                    }}
                  >
                    Stop seeding
                  </Button>
                )}
                {torrent.state === "stopped" && (
                  <p className="text-xs text-muted">
                    Stopped. Published episodes remain in the library.
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
