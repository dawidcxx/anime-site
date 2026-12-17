import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { animeLanguageLabels } from "@/components/AnimeLanguageSelect";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { Input } from "@/components/ui/Inputs";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";

export function AdminLibraryPage() {
  const { data, error, isLoading } = useLoading("catalog", () =>
    catalogApi.list(),
  );
  const [query, setQuery] = useState("");
  const results = data?.anime.filter((anime) =>
    anime.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <main className="mx-auto w-full max-w-4xl space-y-5 px-5 pt-8 pb-12 sm:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Manage library</h1>
          <p className="mt-2 text-sm text-muted">
            Choose a series to edit its details, seasons, and episodes.
          </p>
        </div>
        <Link to="/admin/register" className={buttonClasses("primary", "sm")}>
          Register anime
        </Link>
      </div>
      {error && (
        <Alert variant="danger" role="alert">
          {toErrorMessage(error, "Failed to load the library")}
        </Alert>
      )}
      {isLoading && <p className="text-sm text-muted">Loading library…</p>}
      {data && data.anime.length === 0 && (
        <Alert>Register your first anime to start building the library.</Alert>
      )}
      {data && data.anime.length > 0 && (
        <>
          <label className="grid max-w-sm gap-2 text-sm font-medium">
            Find anime
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          {results?.length === 0 && <Alert>No anime match your search.</Alert>}
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {results?.map((anime) => (
              <li key={anime.id}>
                <Link
                  to="/admin/anime/$animeId"
                  params={{ animeId: anime.id }}
                  className="flex flex-wrap items-center gap-3 px-5 py-4 hover:text-primary"
                >
                  <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                    {anime.title}
                  </span>
                  <Badge>{animeLanguageLabels[anime.language]}</Badge>
                  <Badge>
                    {anime.seasons.length}{" "}
                    {anime.seasons.length === 1 ? "season" : "seasons"}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
