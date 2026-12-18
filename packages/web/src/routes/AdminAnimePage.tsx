import { uuidFromString } from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { EditAnimeForm } from "@/components/EditAnimeForm";
import { Alert } from "@/components/ui/Alert";
import { buttonClasses } from "@/components/ui/Button";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";

export function AdminAnimePage({ animeId }: { animeId: string }) {
  const {
    data: anime,
    error,
    isLoading,
    mutate,
  } = useLoading(`admin:anime:${animeId.toLowerCase()}`, () =>
    catalogApi.getAdminAnime({ params: { animeId: uuidFromString(animeId) } }),
  );

  return (
    <main className="mx-auto w-full max-w-4xl px-5 pt-8 pb-12 sm:px-8">
      <Link to="/admin" className="text-sm text-muted hover:text-foreground">
        ← Manage library
      </Link>
      {error && (
        <Alert variant="danger" className="mt-4" role="alert">
          {toErrorMessage(error, "Failed to load the anime")}
        </Alert>
      )}
      {isLoading && <p className="mt-4 text-sm text-muted">Loading anime…</p>}
      {anime && (
        <>
          <h1 className="mt-3 text-3xl font-semibold wrap-anywhere">
            {anime.title}
          </h1>
          <EditAnimeForm
            key={anime.id}
            anime={anime}
            onSaved={(updated) =>
              mutate((current) => current && { ...current, ...updated }, {
                revalidate: false,
              })
            }
          />
          <section className="mt-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Seasons</h2>
              <Link
                to="/admin/register"
                search={{ animeId: anime.id }}
                className={buttonClasses("primary", "sm")}
              >
                Add season
              </Link>
            </div>
            {anime.seasons.length === 0 ? (
              <Alert>No seasons yet.</Alert>
            ) : (
              <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
                {anime.seasons.map((season) => (
                  <li key={season.id}>
                    <Link
                      to="/admin/seasons/$seasonId"
                      params={{ seasonId: season.id }}
                      className="flex items-center gap-4 px-5 py-3 hover:text-primary"
                    >
                      <img
                        src={season.coverImageUrl}
                        alt=""
                        className="aspect-[3/4] w-10 rounded bg-raised object-cover"
                      />
                      <span>
                        <span className="block font-medium">
                          Season {season.seasonNumber}
                        </span>
                        {season.displayTitle && (
                          <span className="text-sm text-muted">
                            {season.displayTitle}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
