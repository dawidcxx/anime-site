import {
  type AnimeLanguage,
  DEFAULT_ANIME_LANGUAGE,
  uuidFromString,
} from "@anime-site/common";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AnimeLanguageSelect } from "@/components/AnimeLanguageSelect";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Inputs";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";
import { uploadFile } from "@/lib/upload";

export function RegisterAnimePage() {
  const search = useSearch({ strict: false }) as {
    animeId?: unknown;
    returnTo?: unknown;
    release?: unknown;
  };
  const existingAnimeId =
    typeof search.animeId === "string" ? search.animeId : undefined;
  const returnToSnatcher = search.returnTo === "snatcher";
  const returnRelease =
    typeof search.release === "string" ? search.release : undefined;

  return (
    <RegisterAnimeForm
      key={existingAnimeId ?? "new"}
      existingAnimeId={existingAnimeId}
      returnRelease={returnToSnatcher ? returnRelease : undefined}
    />
  );
}

function RegisterAnimeForm({
  existingAnimeId,
  returnRelease,
}: {
  existingAnimeId?: string;
  returnRelease?: string;
}) {
  const navigate = useNavigate();
  const {
    data: catalog,
    error: catalogError,
    isLoading: catalogLoading,
    reload: reloadCatalog,
  } = useLoading("catalog", () => catalogApi.list());

  const selectedAnime = existingAnimeId
    ? catalog?.anime.find((item) => item.id === existingAnimeId)
    : undefined;
  const [newAnimeTitle, setNewAnimeTitle] = useState("");
  const [newAnimeLanguage, setNewAnimeLanguage] = useState<AnimeLanguage>(
    DEFAULT_ANIME_LANGUAGE,
  );
  const [includeFirstSeason, setIncludeFirstSeason] = useState(true);
  const addSeason = Boolean(existingAnimeId) || includeFirstSeason;
  const [seasonNumber, setSeasonNumber] = useState("1");
  const [seasonDisplayTitle, setSeasonDisplayTitle] = useState("");
  const [seasonDescription, setSeasonDescription] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdAnimeId, setCreatedAnimeId] = useState<string | null>(null);
  const createdCoverMediaIdRef = useRef<string | null>(null);
  const defaultsAppliedRef = useRef(false);

  useEffect(() => {
    if (defaultsAppliedRef.current) return;
    if (selectedAnime) {
      defaultsAppliedRef.current = true;
      const nextNumber =
        selectedAnime.seasons.reduce(
          (highest, season) => Math.max(highest, season.seasonNumber),
          0,
        ) + 1;
      setSeasonNumber(String(nextNumber));
    }
  }, [selectedAnime]);

  const isAddSeasonMode = Boolean(existingAnimeId);
  const missingExistingAnime =
    Boolean(existingAnimeId) &&
    !catalogLoading &&
    !catalogError &&
    catalog !== undefined &&
    !selectedAnime;

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setStatus(null);
    setProgress(null);
    if (isAddSeasonMode && !selectedAnime) {
      setError("The selected anime could not be found.");
      return;
    }
    setSubmitting(true);
    let createdSeasonId: string | null = null;
    try {
      if (!existingAnimeId && !createdAnimeId) {
        if (!newAnimeTitle.trim()) {
          throw new Error("Enter a title for the anime.");
        }
      }
      if (addSeason) {
        const parsedSeasonNumber = Number(seasonNumber);
        if (!Number.isInteger(parsedSeasonNumber) || parsedSeasonNumber < 1) {
          throw new Error("Enter a season number of 1 or higher.");
        }
        if (!seasonDescription.trim()) {
          throw new Error("Enter a description for the season.");
        }
        if (!coverFile && !createdCoverMediaIdRef.current) {
          throw new Error("Choose a cover image for the season.");
        }
      }

      let animeId = existingAnimeId ?? createdAnimeId;
      if (!animeId) {
        setStatus("Creating anime…");
        const created = await catalogApi.createAnime({
          body: { title: newAnimeTitle.trim(), language: newAnimeLanguage },
        });
        animeId = created.id;
        setCreatedAnimeId(animeId);
      }

      if (addSeason) {
        let coverMediaId = createdCoverMediaIdRef.current;
        if (!coverMediaId) {
          setStatus("Uploading cover image…");
          const uploaded = await uploadFile(
            coverFile!,
            "cover",
            (done, total) =>
              setProgress(Math.round((done / Math.max(total, 1)) * 100)),
          );
          coverMediaId = uploaded.mediaId;
          createdCoverMediaIdRef.current = coverMediaId;
        }
        setStatus("Creating season…");
        setProgress(null);
        const createdSeason = await catalogApi.createSeason({
          body: {
            animeId: uuidFromString(animeId),
            seasonNumber: Number(seasonNumber),
            displayTitle: seasonDisplayTitle.trim() || null,
            description: seasonDescription.trim(),
            coverMediaId: uuidFromString(coverMediaId),
          },
        });
        createdSeasonId = createdSeason.id;
      }

      await reloadCatalog();
      if (returnRelease) {
        navigate({
          to: "/snatcher/new",
          search: { release: returnRelease },
        });
      } else if (createdSeasonId) {
        navigate({
          to: "/admin/seasons/$seasonId",
          params: { seasonId: createdSeasonId },
        });
      } else {
        navigate({ to: "/admin/anime/$animeId", params: { animeId } });
      }
    } catch (err) {
      setError(toErrorMessage(err, "Failed to save the catalog entry"));
      setStatus(null);
    } finally {
      setSubmitting(false);
      setProgress(null);
    }
  };

  return (
    <main className="mx-auto w-full min-w-0 max-w-2xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
      {selectedAnime ? (
        <Link
          to="/admin/anime/$animeId"
          params={{ animeId: selectedAnime.id }}
          className="text-sm text-muted hover:text-foreground"
        >
          ← {selectedAnime.title}
        </Link>
      ) : (
        <Link to="/admin" className="text-sm text-muted hover:text-foreground">
          ← Manage library
        </Link>
      )}
      <h1 className="mt-3 text-3xl font-semibold">
        {isAddSeasonMode && selectedAnime
          ? `Add season to ${selectedAnime.title}`
          : "Register anime"}
      </h1>
      <p className="mt-2 text-sm text-muted">
        {isAddSeasonMode
          ? "Create a new season without uploading an episode."
          : "Add an anime to the catalog, optionally with its first season. Episodes can be uploaded or snatched later."}
      </p>

      {isAddSeasonMode && catalogLoading && (
        <p className="mt-5 text-sm text-muted">Loading series…</p>
      )}
      {catalogError && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(catalogError, "Failed to load the catalog")}
        </Alert>
      )}
      {missingExistingAnime && (
        <Alert variant="danger" className="mt-5" role="alert">
          The selected anime no longer exists.{" "}
          <Link to="/admin" className="font-semibold underline">
            Return to the library manager
          </Link>
          .
        </Alert>
      )}

      {(!isAddSeasonMode || selectedAnime) && (
        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <fieldset
            disabled={submitting}
            className="space-y-4 rounded-2xl border border-line bg-surface p-5"
          >
            {!isAddSeasonMode && (
              <div className="grid gap-2">
                <label
                  htmlFor="new-anime-title"
                  className="text-sm font-medium"
                >
                  Anime title
                </label>
                <Input
                  id="new-anime-title"
                  value={newAnimeTitle}
                  onChange={(event) => setNewAnimeTitle(event.target.value)}
                  disabled={createdAnimeId !== null}
                  placeholder="e.g. Frieren"
                />
              </div>
            )}
            {!isAddSeasonMode && (
              <AnimeLanguageSelect
                value={newAnimeLanguage}
                onChange={setNewAnimeLanguage}
                disabled={createdAnimeId !== null}
              />
            )}

            {!isAddSeasonMode && (
              <label className="flex items-start gap-3 rounded-xl border border-line bg-background/40 p-4 text-sm">
                <input
                  type="checkbox"
                  checked={includeFirstSeason}
                  onChange={(event) =>
                    setIncludeFirstSeason(event.target.checked)
                  }
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="block font-medium">
                    Add the first season now
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">
                    You can register just the anime and add seasons later.
                  </span>
                </span>
              </label>
            )}

            {addSeason && (
              <div className="space-y-4 rounded-xl border border-line bg-background/40 p-4">
                <h2 className="text-sm font-semibold">Season details</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <label
                      htmlFor="season-number"
                      className="text-sm font-medium"
                    >
                      Season number
                    </label>
                    <Input
                      id="season-number"
                      type="number"
                      min={1}
                      step={1}
                      value={seasonNumber}
                      onChange={(event) => setSeasonNumber(event.target.value)}
                    />
                  </div>
                  <div className="grid gap-2">
                    <label
                      htmlFor="season-display-title"
                      className="text-sm font-medium"
                    >
                      Display title (optional)
                    </label>
                    <Input
                      id="season-display-title"
                      value={seasonDisplayTitle}
                      onChange={(event) =>
                        setSeasonDisplayTitle(event.target.value)
                      }
                      placeholder="e.g. The Journey's End"
                    />
                  </div>
                </div>
                <div className="grid gap-2">
                  <label
                    htmlFor="season-description"
                    className="text-sm font-medium"
                  >
                    Description
                  </label>
                  <Textarea
                    id="season-description"
                    value={seasonDescription}
                    onChange={(event) =>
                      setSeasonDescription(event.target.value)
                    }
                    placeholder="A short description of this season."
                  />
                </div>
                <div className="grid gap-2">
                  <label htmlFor="season-cover" className="text-sm font-medium">
                    Cover image
                  </label>
                  <Input
                    id="season-cover"
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                      setCoverFile(event.target.files?.[0] ?? null);
                      createdCoverMediaIdRef.current = null;
                    }}
                  />
                  {coverFile && (
                    <p className="text-xs text-muted">{coverFile.name}</p>
                  )}
                </div>
              </div>
            )}
          </fieldset>

          <div className="space-y-3">
            {error && (
              <Alert variant="danger" role="alert">
                {error}
              </Alert>
            )}
            <div role="status">
              {status && (
                <Alert variant="info">
                  {status}
                  {progress !== null && (
                    <span className="ml-2 font-mono">{progress}%</span>
                  )}
                </Alert>
              )}
            </div>
            {progress !== null && (
              <progress
                className="h-2 w-full accent-primary"
                value={progress}
                max={100}
                aria-label="Cover upload progress"
              />
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={submitting}>
                {submitting
                  ? "Saving…"
                  : isAddSeasonMode
                    ? "Add season"
                    : "Register anime"}
              </Button>
            </div>
          </div>
        </form>
      )}
    </main>
  );
}
