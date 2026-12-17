import type {
  CatalogResponse,
  Season,
  SeasonDetailResponse,
  Uuid,
} from "@anime-site/common";
import { type FormEvent, useRef, useState } from "react";
import { mutate } from "swr";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Inputs";
import { catalogApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";
import { uploadFile } from "@/lib/upload";

export function EditSeasonCoverForm({ season }: { season: Season }) {
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const uploaded = useRef<Uuid | undefined>(undefined);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || saving) return;
    const form = event.currentTarget;
    setSaving(true);
    setError(null);
    try {
      if (!uploaded.current) {
        setStatus("Uploading thumbnail…");
        uploaded.current = (await uploadFile(file, "cover")).mediaId;
      }
      setStatus("Saving thumbnail…");
      const updated = await catalogApi.setSeasonCover({
        params: { seasonId: season.id },
        body: { coverMediaId: uploaded.current },
      });
      await Promise.all([
        mutate<SeasonDetailResponse>(
          `season:${season.id}`,
          (detail) => detail && { ...detail, season: updated },
          { revalidate: false },
        ),
        mutate<CatalogResponse>(
          "catalog",
          (catalog) =>
            catalog && {
              anime: catalog.anime.map((entry) =>
                entry.id === updated.animeId
                  ? {
                      ...entry,
                      seasons: entry.seasons.map((item) =>
                        item.id === updated.id ? updated : item,
                      ),
                    }
                  : entry,
              ),
            },
          { revalidate: false },
        ),
      ]);
      form.reset();
      setFile(null);
      uploaded.current = undefined;
      setStatus("Thumbnail updated.");
    } catch (err) {
      setStatus("");
      setError(toErrorMessage(err, "Failed to update the thumbnail"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="mt-5" onSubmit={onSubmit}>
      <fieldset
        disabled={saving}
        className="space-y-4 rounded-2xl border border-line bg-surface p-5"
      >
        <legend className="px-2 text-sm font-semibold">Season thumbnail</legend>
        <div className="flex flex-wrap items-start gap-4">
          <img
            src={season.coverImageUrl}
            alt="Current season thumbnail"
            className="aspect-[3/4] w-20 rounded-lg border border-line bg-raised object-cover"
          />
          <label className="grid min-w-0 flex-1 gap-2 text-sm font-medium">
            Replace thumbnail image
            <Input
              type="file"
              accept="image/*"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                uploaded.current = undefined;
                setStatus("");
                setError(null);
              }}
            />
            <span className="text-xs font-normal text-muted">
              This image appears on the season page and its catalog card.
            </span>
          </label>
        </div>
        {error && (
          <Alert variant="danger" role="alert">
            {error}
          </Alert>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" disabled={!file}>
            Save thumbnail
          </Button>
          <span className="text-sm text-muted" role="status">
            {status}
          </span>
        </div>
      </fieldset>
    </form>
  );
}