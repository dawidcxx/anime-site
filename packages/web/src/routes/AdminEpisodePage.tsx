import {
  type AnimeLanguage,
  type Episode,
  type SeasonDetailResponse,
  type Uuid,
  uuidFromString,
} from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useRef, useState } from "react";
import { mutate } from "swr";
import {
  AudioLanguageSelect,
  animeLanguageLabels,
} from "@/components/AnimeLanguageSelect";
import { EpisodeMediaTools } from "@/components/EpisodeMediaTools";
import { EpisodeVideoSelect } from "@/components/EpisodeVideoSelect";
import { Alert } from "@/components/ui/Alert";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Input } from "@/components/ui/Inputs";
import { VideoPlayer } from "@/components/VideoPlayer";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";
import { uploadFile } from "@/lib/upload";

export function AdminEpisodePage({ episodeId }: { episodeId: string }) {
  const { data, error, isLoading, reload } = useLoading(
    `episode:${episodeId.toLowerCase()}`,
    async () =>
      catalogApi.getEpisode({
        params: { episodeId: uuidFromString(episodeId) },
      }),
  );
  const [durationSeconds, setDurationSeconds] = useState<number>();
  const [selectedId, setSelectedId] = useState<Uuid>();
  const video =
    data?.videos.find(({ id }) => id === selectedId) ??
    data?.videos.find(({ url }) => url === data.episode.videoUrl) ??
    data?.videos[0];

  async function onSaved(episode: Episode) {
    await Promise.all([
      reload(),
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
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Video preview</h2>
              <Link to="/admin/videos" className={buttonClasses("ghost", "sm")}>
                Manage video files
              </Link>
            </div>
            {video ? (
              <>
                <EpisodeVideoSelect
                  episodeTitle={
                    data.episode.title ??
                    `Episode ${data.episode.episodeNumber}`
                  }
                  selected={video}
                  videos={data.videos}
                  onChange={(video) => {
                    setDurationSeconds(undefined);
                    setSelectedId(video.id);
                  }}
                />
                <VideoPlayer
                  key={video.id}
                  videoUrl={video.url}
                  subtitles={data.subtitles}
                  skipRanges={data.skipRanges}
                  onDuration={setDurationSeconds}
                />
              </>
            ) : (
              <p className="text-sm text-muted">No video files yet.</p>
            )}
          </section>
          <AddVideoForm
            episodeId={data.episode.id}
            seriesLanguage={data.anime.language}
            onAdded={async (videoId) => {
              await reload();
              setDurationSeconds(undefined);
              setSelectedId(videoId);
            }}
          />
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
  const [audioLanguage, setAudioLanguage] = useState<AnimeLanguage | null>();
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
      setAudioLanguage(undefined);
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
        <legend className="px-2 text-sm font-semibold">
          Episode properties
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium">
            Episode title (optional)
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          {episode.videoUrl && (
            <div>
              <AudioLanguageSelect
                value={
                  audioLanguage === undefined
                    ? episode.audioLanguage
                    : audioLanguage
                }
                seriesLanguage={seriesLanguage}
                onChange={setAudioLanguage}
              />
              <p className="mt-1 text-xs text-muted">
                Applies to the default video file.
              </p>
            </div>
          )}
        </div>
        {error && (
          <Alert variant="danger" role="alert">
            {error}
          </Alert>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm">
            Save episode properties
          </Button>
          <span className="text-sm text-muted" role="status">
            {saving ? "Saving…" : saved ? "Episode properties saved." : ""}
          </span>
        </div>
      </fieldset>
    </form>
  );
}

function AddVideoForm({
  episodeId,
  seriesLanguage,
  onAdded,
}: {
  episodeId: Uuid;
  seriesLanguage: AnimeLanguage;
  onAdded: (id: Uuid) => Promise<void>;
}) {
  const [language, setLanguage] = useState<AnimeLanguage | null>(null);
  const [label, setLabel] = useState("");
  const [progress, setProgress] = useState<number>();
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadedId = useRef<Uuid>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = fileInput.current?.files?.[0];
    if (!file || progress !== undefined) return;
    setProgress(0);
    setMessage(undefined);
    setError(undefined);
    try {
      uploadedId.current ??= (
        await uploadFile(file, "video", (done, total) => {
          setProgress(Math.round((done / total) * 100));
        })
      ).mediaId;
      const video = await catalogApi.addEpisodeVideo({
        params: { episodeId },
        body: {
          mediaFileId: uploadedId.current,
          audioLanguage: language ?? seriesLanguage,
          label: label.trim() || null,
        },
      });
      uploadedId.current = null;
      if (fileInput.current) fileInput.current.value = "";
      setLabel("");
      setMessage(`Added ${animeLanguageLabels[video.audioLanguage]} video.`);
      await onAdded(video.id);
    } catch (error) {
      setError(toErrorMessage(error, "Failed to add video"));
    } finally {
      setProgress(undefined);
    }
  }

  return (
    <form onSubmit={submit}>
      <fieldset
        disabled={progress !== undefined}
        className="space-y-4 rounded-2xl border border-line bg-surface p-5"
      >
        <legend className="px-2 text-sm font-semibold">Add a video file</legend>
        <label className="grid gap-2 text-sm font-medium">
          MP4 file
          <Input
            type="file"
            accept=".mp4,video/mp4"
            required
            ref={fileInput}
            onChange={() => {
              uploadedId.current = null;
            }}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <AudioLanguageSelect
            value={language}
            seriesLanguage={seriesLanguage}
            onChange={setLanguage}
          />
          <label className="grid gap-2 text-sm font-medium">
            Video label (optional)
            <Input
              placeholder="e.g. nyaa.si original or 720p"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
            />
          </label>
        </div>
        <Button type="submit" size="sm">
          Upload video
        </Button>
        {progress !== undefined && (
          <p role="status" className="text-sm text-muted">
            {progress < 100 ? `Uploading ${progress}%…` : "Adding video…"}
          </p>
        )}
        {message && (
          <p role="status" className="text-sm text-muted">
            {message}
          </p>
        )}
        {error && (
          <Alert variant="danger" role="alert">
            {error}
          </Alert>
        )}
      </fieldset>
    </form>
  );
}
