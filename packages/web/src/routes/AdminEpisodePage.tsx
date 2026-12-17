import {
  type AnimeLanguage,
  type Episode,
  type SeasonDetailResponse,
  uuidFromString,
} from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { mutate } from "swr";
import { AudioLanguageSelect } from "@/components/AnimeLanguageSelect";
import { EpisodeMediaTools } from "@/components/EpisodeMediaTools";
import { Alert } from "@/components/ui/Alert";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Input } from "@/components/ui/Inputs";
import { VideoPlayer } from "@/components/VideoPlayer";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";

export function AdminEpisodePage({ episodeId }: { episodeId: string }) {
  const {
    data,
    error,
    isLoading,
    mutate: mutateEpisode,
    reload,
  } = useLoading(`episode:${episodeId.toLowerCase()}`, async () =>
    catalogApi.getEpisode({ params: { episodeId: uuidFromString(episodeId) } }),
  );
  const [durationSeconds, setDurationSeconds] = useState<number>();

  async function onSaved(episode: Episode) {
    await Promise.all([
      mutateEpisode((detail) => detail && { ...detail, episode }, {
        revalidate: false,
      }),
      mutate<SeasonDetailResponse>(
        `season:${episode.seasonId}`,
        (detail) =>
          detail && {
            ...detail,
            episodes: detail.episodes.map((item) =>
              item.id === episode.id ? episode : item,
            ),
          },
        { revalidate: false },
      ),
    ]);
  }

  return (
    <main className="mx-auto w-full max-w-4xl space-y-5 px-5 pt-8 pb-12 sm:px-8">
      {data ? (
        <Link
          to="/admin/seasons/$seasonId"
          params={{ seasonId: data.season.id }}
          className="text-sm text-muted hover:text-foreground"
        >
          ← {data.anime.title} · Season {data.season.seasonNumber}
        </Link>
      ) : (
        <Link to="/admin" className="text-sm text-muted hover:text-foreground">
          ← Manage library
        </Link>
      )}
      {error && (
        <Alert variant="danger" role="alert">
          {toErrorMessage(error, "Failed to load the episode")}
        </Alert>
      )}
      {isLoading && <p className="text-sm text-muted">Loading episode…</p>}
      {data && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-3xl font-semibold">
              Episode {data.episode.episodeNumber}
            </h1>
            <Link
              to="/episodes/$episodeId"
              params={{ episodeId: data.episode.id }}
              className={buttonClasses("ghost", "sm")}
            >
              View episode
            </Link>
          </div>
          <EditEpisodeForm
            episode={data.episode}
            seriesLanguage={data.anime.language}
            onSaved={onSaved}
          />
          <section aria-label="Video preview" className="space-y-3">
            <h2 className="text-lg font-semibold">Video preview</h2>
            <VideoPlayer
              videoUrl={data.episode.videoUrl}
              subtitles={data.subtitles}
              skipRanges={data.skipRanges}
              onDuration={setDurationSeconds}
            />
          </section>
          <EpisodeMediaTools
            episodeId={data.episode.id}
            durationSeconds={durationSeconds}
            initialSkipRanges={data.skipRanges}
            onUpdated={reload}
          />
        </>
      )}
    </main>
  );
}

function EditEpisodeForm({
  episode,
  seriesLanguage,
  onSaved,
}: {
  episode: Episode;
  seriesLanguage: AnimeLanguage;
  onSaved: (episode: Episode) => Promise<void>;
}) {
  const [title, setTitle] = useState(episode.title ?? "");
  const [audioLanguage, setAudioLanguage] = useState(episode.audioLanguage);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const updated = await catalogApi.updateEpisode({
        params: { episodeId: episode.id },
        body: { title: title.trim() || null, audioLanguage },
      });
      await onSaved(updated);
      setTitle(updated.title ?? "");
      setSaved(true);
    } catch (error) {
      setError(toErrorMessage(error, "Failed to save episode details"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <fieldset
        disabled={saving}
        className="space-y-4 rounded-2xl border border-line bg-surface p-5"
      >
        <legend className="px-2 text-sm font-semibold">Video properties</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium">
            Episode title (optional)
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <AudioLanguageSelect
            value={audioLanguage}
            seriesLanguage={seriesLanguage}
            onChange={setAudioLanguage}
          />
        </div>
        {error && (
          <Alert variant="danger" role="alert">
            {error}
          </Alert>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm">
            Save video properties
          </Button>
          <span className="text-sm text-muted" role="status">
            {saving ? "Saving…" : saved ? "Video properties saved." : ""}
          </span>
        </div>
      </fieldset>
    </form>
  );
}
