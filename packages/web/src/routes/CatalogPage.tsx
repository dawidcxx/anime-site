import { Link } from "@tanstack/react-router";
import { AppHeader } from "@/components/AppHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi, membersApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";

export function CatalogPage() {
  const { data, error, isLoading } = useLoading("catalog", () =>
    catalogApi.list(),
  );
  const { data: me } = useLoading("me", () => membersApi.me());
  const anime = data?.anime ?? [];

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 font-mono text-xs tracking-widest text-primary uppercase">
              Private library
            </p>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Catalog
            </h1>
            <p className="mt-2 max-w-xl text-sm text-muted">
              Pick a season and watch an episode. Signed-in members can comment
              and see each other&apos;s recent watches.
            </p>
          </div>
          {me?.isUploader && (
            <Link
              to="/upload"
              className="inline-flex min-h-10 items-center justify-center rounded-md border border-transparent bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary/85"
            >
              Upload episode
            </Link>
          )}
        </div>

        {error && (
          <Alert variant="danger" className="mb-6" role="alert">
            {toErrorMessage(error, "Failed to load the catalog")}
          </Alert>
        )}

        {isLoading && <p className="text-sm text-muted">Loading catalog…</p>}

        {!isLoading && !error && anime.length === 0 && (
          <Alert className="mb-6">
            No seasons yet.{" "}
            {me?.isUploader
              ? "Upload an episode to create the first anime and season inline."
              : "The uploader has not added anything yet."}
          </Alert>
        )}

        <div className="space-y-10">
          {anime.map((entry) => (
            <section key={entry.id} aria-labelledby={`anime-${entry.id}`}>
              <div className="mb-4 flex items-baseline gap-3">
                <h2 id={`anime-${entry.id}`} className="text-xl font-semibold">
                  {entry.title}
                </h2>
                <Badge>{entry.seasons.length} season(s)</Badge>
              </div>
              {entry.seasons.length === 0 ? (
                <p className="text-sm text-muted">No seasons yet.</p>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {entry.seasons.map((season) => (
                    <Link
                      key={season.id}
                      to="/seasons/$seasonId"
                      params={{ seasonId: season.id }}
                      className="group overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-primary/50"
                    >
                      <img
                        src={season.coverImageUrl}
                        alt={`${entry.title} cover art`}
                        className="aspect-[3/4] w-full object-cover"
                      />
                      <div className="p-4">
                        <div className="flex items-center gap-2">
                          <Badge variant="accent">
                            Season {season.seasonNumber}
                          </Badge>
                          {season.displayTitle && (
                            <span className="truncate text-sm font-medium">
                              {season.displayTitle}
                            </span>
                          )}
                        </div>
                        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">
                          {season.description}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}