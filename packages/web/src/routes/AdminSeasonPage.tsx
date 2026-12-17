import { uuidFromString } from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { EditSeasonCoverForm } from "@/components/EditSeasonCoverForm";
import { Alert } from "@/components/ui/Alert";
import { buttonClasses } from "@/components/ui/Button";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";

export function AdminSeasonPage({ seasonId }: { seasonId: string }) {
  const { data, error, isLoading } = useLoading(
    `season:${seasonId.toLowerCase()}`,
    async () =>
      catalogApi.getSeason({ params: { seasonId: uuidFromString(seasonId) } }),
  );

  return (
    <main className="mx-auto w-full max-w-4xl px-5 pt-8 pb-12 sm:px-8">
      {data ? (
        <Link
          to="/admin/anime/$animeId"
          params={{ animeId: data.anime.id }}
          className="text-sm text-muted hover:text-foreground"
        >
          ← {data.anime.title}
        </Link>
      ) : (
        <Link to="/admin" className="text-sm text-muted hover:text-foreground">
          ← Manage library
        </Link>
      )}
      {error && (
        <Alert variant="danger" className="mt-4" role="alert">
          {toErrorMessage(error, "Failed to load the season")}
        </Alert>
      )}
      {isLoading && <p className="mt-4 text-sm text-muted">Loading season…</p>}
      {data && (
        <>
          <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-3xl font-semibold">
                Season {data.season.seasonNumber}
              </h1>
              {data.season.displayTitle && (
                <p className="mt-2 text-sm text-muted">
                  {data.season.displayTitle}
                </p>
              )}
            </div>
            <Link
              to="/seasons/$seasonId"
              params={{ seasonId: data.season.id }}
              className={buttonClasses("ghost", "sm")}
            >
              View season
            </Link>
          </div>
          <EditSeasonCoverForm key={data.season.id} season={data.season} />
          <section className="mt-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Episodes</h2>
              <Link
                to="/admin/upload"
                search={{ seasonId: data.season.id }}
                className={buttonClasses("primary", "sm")}
              >
                Upload episode
              </Link>
            </div>
            {data.episodes.length === 0 ? (
              <Alert>No episodes yet.</Alert>
            ) : (
              <ol className="divide-y divide-line rounded-2xl border border-line bg-surface">
                {data.episodes.map((episode) => (
                  <li key={episode.id}>
                    <Link
                      to="/admin/episodes/$episodeId"
                      params={{ episodeId: episode.id }}
                      className="flex items-baseline gap-4 px-5 py-3 hover:text-primary"
                    >
                      <span className="font-mono text-sm text-primary">
                        {String(episode.episodeNumber).padStart(2, "0")}
                      </span>
                      <span className="font-medium">
                        {episode.title ?? `Episode ${episode.episodeNumber}`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}
    </main>
  );
}
