import type {
  Anime,
  AnimeLanguage,
  CatalogResponse,
  EpisodeDetailResponse,
  SeasonDetailResponse,
  Uuid,
} from "@anime-site/common";
import { type FormEvent, useRef, useState } from "react";
import { mutate } from "swr";
import { AnimeLanguageSelect } from "@/components/AnimeLanguageSelect";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Inputs";
import { catalogApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";
import { uploadFile } from "@/lib/upload";

export function EditAnimeForm({ anime }: { anime: Anime }) {
  const [title, setTitle] = useState(anime.title);
  const [description, setDescription] = useState(anime.description ?? "");
  const [language, setLanguage] = useState<AnimeLanguage>();
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [removeBanner, setRemoveBanner] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const bannerInput = useRef<HTMLInputElement>(null);
  const uploadedBanner = useRef<Uuid | undefined>(undefined);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status || !title.trim()) return;
    setError(null);
    setSaved(false);
    setStatus("Saving…");
    try {
      if (bannerFile && !uploadedBanner.current) {
        setStatus("Uploading banner…");
        const uploaded = await uploadFile(bannerFile, "cover");
        uploadedBanner.current = uploaded.mediaId;
        setStatus("Saving…");
      }

      const updated = await catalogApi.updateAnime({
        params: { animeId: anime.id },
        body: {
          title: title.trim() === anime.title ? undefined : title.trim(),
          description: description.trim() || null,
          language: language === anime.language ? undefined : language,
          bannerMediaId: removeBanner ? null : uploadedBanner.current,
        },
      });
      await Promise.all([
        mutate<CatalogResponse>(
          "catalog",
          (catalog) =>
            catalog && {
              anime: catalog.anime.map((entry) =>
                entry.id === updated.id ? { ...entry, ...updated } : entry,
              ),
            },
          { revalidate: false },
        ),
        mutate<SeasonDetailResponse>(
          (key) => typeof key === "string" && key.startsWith("season:"),
          (detail) =>
            detail?.anime.id === updated.id
              ? { ...detail, anime: updated }
              : detail,
          { revalidate: false },
        ),
        mutate<EpisodeDetailResponse>(
          (key) => typeof key === "string" && key.startsWith("episode:"),
          (detail) =>
            detail?.anime.id === updated.id
              ? { ...detail, anime: updated }
              : detail,
          { revalidate: false },
        ),
      ]);
      setTitle(updated.title);
      setDescription(updated.description ?? "");
      setLanguage(undefined);
      setBannerFile(null);
      setRemoveBanner(false);
      uploadedBanner.current = undefined;
      if (bannerInput.current) bannerInput.current.value = "";
      setSaved(true);
    } catch (err) {
      setError(toErrorMessage(err, "Failed to save series details"));
    } finally {
      setStatus(null);
    }
  }

  return (
    <form className="mt-5" onSubmit={onSubmit}>
      <fieldset
        disabled={status !== null}
        className="space-y-4 rounded-2xl border border-line bg-surface p-5"
      >
        <legend className="px-2 text-sm font-semibold">Series details</legend>
        <label className="grid gap-2 text-sm font-medium">
          Anime title
          <Input
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <AnimeLanguageSelect
          value={language ?? anime.language}
          onChange={setLanguage}
        />
        <label className="grid gap-2 text-sm font-medium">
          Series description
          <Textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={4}
          />
        </label>
        <label className="grid gap-2 text-sm font-medium">
          {anime.bannerImageUrl ? "Replace banner image" : "Banner image"}
          <Input
            ref={bannerInput}
            type="file"
            accept="image/*"
            disabled={removeBanner}
            onChange={(event) => {
              setBannerFile(event.target.files?.[0] ?? null);
              uploadedBanner.current = undefined;
            }}
          />
        </label>
        {anime.bannerImageUrl && (
          <label className="flex items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              checked={removeBanner}
              disabled={bannerFile !== null}
              onChange={(event) => setRemoveBanner(event.target.checked)}
            />
            Remove current banner
          </label>
        )}
        {error && (
          <Alert variant="danger" role="alert">
            {error}
          </Alert>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" disabled={!title.trim()}>
            Save changes
          </Button>
          <span className="text-sm text-muted" role="status">
            {status ?? (saved ? "Series details saved." : "")}
          </span>
        </div>
      </fieldset>
    </form>
  );
}
