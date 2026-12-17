import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { EditAnimeForm } from "@/components/EditAnimeForm";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi, membersApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";

export function CatalogPage() {
  const [editingAnimeId, setEditingAnimeId] = useState<string | null>(null);
  const { data, error, isLoading } = useLoading("catalog", () =>
    catalogApi.list(),
  );
  const { data: me } = useLoading("me", () => membersApi.me());
  const anime = data?.anime ?? [];

  return (
    <main className="mx-auto w-full min-w-0 max-w-6xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12 lg:px-12">
      <div className="catalog-masthead mb-8 border-b border-line pb-6 sm:pb-8">
        <p className="mb-2 text-xs tracking-widest text-primary uppercase lg:hidden">
          Private library
        </p>
        <h1 className="font-serif text-5xl leading-none tracking-tight sm:text-6xl">
          Catalog
        </h1>
      </div>

      {error && (
        <Alert variant="danger" className="mb-6" role="alert">
          {toErrorMessage(error, "Failed to load the catalog")}
        </Alert>
      )}

      {isLoading && <p className="text-sm text-muted">Loading catalog…</p>}

      {me?.isUploader && (
        <div className="mb-6 flex flex-wrap gap-2">
          <Link to="/register" className={buttonClasses("primary", "sm")}>
            Register anime
          </Link>
          <Link to="/upload" className={buttonClasses("secondary", "sm")}>
            Upload episode
          </Link>
        </div>
      )}

      {!isLoading && !error && anime.length === 0 && (
        <section className="rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
          <img
            src="/favicon.svg"
            alt=""
            width={48}
            height={48}
            className="mx-auto mb-4"
          />
          <h2 className="text-lg font-semibold">The library is empty</h2>
          <p className="mt-1 text-sm text-muted">
            {me?.isUploader
              ? "Register an anime or upload an MP4 to add the first season."
              : "Anime will appear here once they’re added."}
          </p>
          {me?.isUploader && (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link to="/register" className={buttonClasses()}>
                Register anime
              </Link>
              <Link to="/upload" className={buttonClasses("secondary")}>
                Upload episode
              </Link>
            </div>
          )}
        </section>
      )}

      <div className="space-y-10">
        {anime.map((entry) => (
          <section key={entry.id} aria-labelledby={`anime-${entry.id}`}>
            <div className="mb-4 flex flex-wrap items-baseline gap-3">
              <h2 id={`anime-${entry.id}`} className="text-xl font-semibold">
                {entry.title}
              </h2>
              <Badge>
                {entry.seasons.length}{" "}
                {entry.seasons.length === 1 ? "season" : "seasons"}
              </Badge>
              {me?.isUploader && (
                <Link
                  to="/register"
                  search={{ animeId: entry.id }}
                  className="text-xs font-medium text-primary underline"
                >
                  Add season
                </Link>
              )}
              {me?.isUploader && entry.seasons.length === 0 && (
                <button
                  type="button"
                  aria-label={`Edit ${entry.title}`}
                  aria-expanded={editingAnimeId === entry.id}
                  disabled={editingAnimeId !== null}
                  className="text-xs text-muted enabled:cursor-pointer hover:enabled:text-foreground hover:enabled:underline"
                  onClick={() => setEditingAnimeId(entry.id)}
                >
                  Edit
                </button>
              )}
            </div>
            {me?.isUploader && editingAnimeId === entry.id && (
              <div className="mb-4">
                <EditAnimeForm
                  anime={entry}
                  onClose={() => setEditingAnimeId(null)}
                />
              </div>
            )}
            {entry.description && (
              <p className="mb-4 text-sm whitespace-pre-line text-muted">
                {entry.description}
              </p>
            )}
            {entry.seasons.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-surface px-4 py-6 text-sm text-muted">
                {entry.bannerImageUrl && (
                  <img
                    src={entry.bannerImageUrl}
                    alt=""
                    className="mb-4 aspect-[3/1] w-full rounded-lg object-cover"
                  />
                )}
                No seasons yet.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
                {entry.seasons.map((season) => (
                  <Link
                    key={season.id}
                    to="/seasons/$seasonId"
                    params={{ seasonId: season.id }}
                    className="min-w-0 overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-primary/50"
                  >
                    <img
                      src={season.coverImageUrl}
                      alt=""
                      loading="lazy"
                      className="aspect-[3/4] w-full bg-raised object-cover"
                    />
                    <div className="p-3 sm:p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="accent">
                          Season {season.seasonNumber}
                        </Badge>
                        {season.displayTitle && (
                          <span className="text-sm font-medium wrap-anywhere">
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
  );
}