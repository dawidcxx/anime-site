import { uuidFromString } from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { EditAnimeForm } from "@/components/EditAnimeForm";
import { EditSeasonCoverForm } from "@/components/EditSeasonCoverForm";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi, membersApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";

export function SeasonPage({ seasonId }: { seasonId: string }) {
  const { data: me } = useLoading("me", () => membersApi.me());
  const [editingSeasonId, setEditingSeasonId] = useState<string | null>(null);
  const editing = editingSeasonId === seasonId;
  const parsedId = tryUuid(seasonId);
  const { data, error, isLoading } = useLoading(
    `season:${seasonId.toLowerCase()}`,
    async () => {
      if (!parsedId) throw new Error("Invalid season link");
      return catalogApi.getSeason({ params: { seasonId: parsedId } });
    },
  );

  return (
    <main className="mx-auto w-full min-w-0 max-w-4xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
      <div className="flex items-center gap-4">
        <Link to="/" className="text-sm text-muted hover:text-foreground">
          ← Back to catalog
        </Link>
        {data && me?.isUploader && (
          <button
            type="button"
            aria-label="Edit season thumbnail and series details"
            aria-expanded={editing}
            disabled={editing}
            className="text-sm text-muted underline-offset-4 enabled:cursor-pointer hover:enabled:text-foreground hover:enabled:underline"
            onClick={() => setEditingSeasonId(seasonId)}
          >
            Edit
          </button>
        )}
      </div>

      {error && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(error, "Failed to load the season")}
        </Alert>
      )}
      {isLoading && <p className="mt-5 text-sm text-muted">Loading season…</p>}

      {data && editing && me?.isUploader && (
        <div key={data.season.id}>
          <EditSeasonCoverForm season={data.season} />
          <EditAnimeForm
            anime={data.anime}
            onClose={() => setEditingSeasonId(null)}
          />
        </div>
      )}
      {data && (
        <div className="mt-5">
          {data.anime.bannerImageUrl && (
            <img
              src={data.anime.bannerImageUrl}
              alt=""
              className="mb-4 aspect-[3/1] w-full rounded-2xl border border-line bg-raised object-cover"
            />
          )}
          <div className="grid gap-6 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-[180px_1fr] sm:p-6">
            <img
              src={data.season.coverImageUrl}
              alt={`${data.anime.title} cover art`}
              className="aspect-[3/4] w-28 rounded-xl border border-line bg-raised object-cover sm:w-full"
            />
            <div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold">{data.anime.title}</h1>
                <Badge variant="accent">
                  Season {data.season.seasonNumber}
                </Badge>
              </div>
              {data.anime.description && (
                <p className="mt-3 text-sm leading-relaxed whitespace-pre-line">
                  {data.anime.description}
                </p>
              )}
              {data.season.displayTitle && (
                <p className="mt-1 font-medium">{data.season.displayTitle}</p>
              )}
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
                    <span className="shrink-0 text-xs text-muted">Watch →</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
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