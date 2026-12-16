import { uuidFromString } from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { AppHeader } from "@/components/AppHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";

export function SeasonPage({ seasonId }: { seasonId: string }) {
  const parsedId = tryUuid(seasonId);
  const { data, error, isLoading } = useLoading(
    `season:${seasonId}`,
    async () => {
      if (!parsedId) throw new Error("Invalid season link");
      return catalogApi.getSeason({ params: { seasonId: parsedId } });
    },
  );

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-4xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
        <Link to="/" className="text-sm text-muted hover:text-foreground">
          ← Back to catalog
        </Link>

        {error && (
          <Alert variant="danger" className="mt-5" role="alert">
            {toErrorMessage(error, "Failed to load the season")}
          </Alert>
        )}
        {isLoading && (
          <p className="mt-5 text-sm text-muted">Loading season…</p>
        )}

        {data && (
          <div className="mt-5">
            <div className="grid gap-6 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-[180px_1fr] sm:p-6">
              <img
                src={data.season.coverImageUrl}
                alt={`${data.anime.title} cover art`}
                className="aspect-[3/4] w-full rounded-xl border border-line object-cover"
              />
              <div>
                <p className="text-sm text-muted">{data.anime.title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-semibold">
                    {data.season.displayTitle ??
                      `Season ${data.season.seasonNumber}`}
                  </h1>
                  <Badge variant="accent">
                    Season {data.season.seasonNumber}
                  </Badge>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-muted">
                  {data.season.description}
                </p>
              </div>
            </div>

            <h2 className="mt-8 mb-3 text-lg font-semibold">Episodes</h2>
            {data.episodes.length === 0 ? (
              <Alert>No episodes uploaded yet.</Alert>
            ) : (
              <ol className="space-y-2">
                {data.episodes.map((episode) => (
                  <li key={episode.id}>
                    <Link
                      to="/episodes/$episodeId"
                      params={{ episodeId: episode.id }}
                      className="flex items-center justify-between gap-4 rounded-lg border border-line bg-surface px-4 py-3 hover:border-primary/50"
                    >
                      <span className="flex min-w-0 items-baseline gap-3">
                        <span className="font-mono text-sm text-primary">
                          {String(episode.episodeNumber).padStart(2, "0")}
                        </span>
                        <span className="truncate text-sm font-medium">
                          {episode.title ?? `Episode ${episode.episodeNumber}`}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-muted">
                        Watch →
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function tryUuid(value: string) {
  try {
    return uuidFromString(value);
  } catch {
    return null;
  }
}