import {
  type AnimeLanguage,
  type Episode,
  type EpisodeVideo,
  type Uuid,
  uuidFromString,
} from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { animeLanguageLabels } from "@/components/AnimeLanguageSelect";
import { CommentsSection } from "@/components/CommentsSection";
import { EpisodeVideoSelect } from "@/components/EpisodeVideoSelect";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { VideoPlayer } from "@/components/VideoPlayer";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi, membersApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";

const AUDIO_LANGUAGE_KEY = "anime-site:episode-audio-language";

export function EpisodePage({ episodeId }: { episodeId: string }) {
  const { data: me } = useLoading("me", () => membersApi.me());
  const { data, error, isLoading } = useLoading(
    `episode:${episodeId.toLowerCase()}`,
    async () =>
      catalogApi.getEpisode({
        params: { episodeId: uuidFromString(episodeId) },
      }),
  );
  const playRecordedRef = useRef(false);
  const [selectedId, setSelectedId] = useState<Uuid>();
  const [preferredLanguage, setPreferredLanguage] = useState<AnimeLanguage>();
  const defaultVideo =
    data?.videos.find(({ url }) => url === data.episode.videoUrl) ??
    data?.videos[0];
  const preferredVideo =
    defaultVideo?.audioLanguage === preferredLanguage
      ? defaultVideo
      : data?.videos.find(
          ({ audioLanguage }) => audioLanguage === preferredLanguage,
        );
  const video =
    data?.videos.find(({ id }) => id === selectedId) ??
    preferredVideo ??
    defaultVideo;
  const episodeTitle =
    data?.episode.title ?? `Episode ${data?.episode.episodeNumber}`;

  useEffect(() => {
    playRecordedRef.current = false;
  }, [episodeId]);

  useEffect(() => {
    try {
      const savedLanguage = window.localStorage.getItem(AUDIO_LANGUAGE_KEY);
      if (savedLanguage === "JPY" || savedLanguage === "eng") {
        setPreferredLanguage(savedLanguage);
      }
    } catch {
      // The preference still works during navigation without storage.
    }
  }, []);

  const selectVideo = (video: EpisodeVideo) => {
    setSelectedId(video.id);
    setPreferredLanguage(video.audioLanguage);
    try {
      window.localStorage.setItem(AUDIO_LANGUAGE_KEY, video.audioLanguage);
    } catch {
      // The preference still works during navigation without storage.
    }
  };

  const recordPlaybackStart = () => {
    if (!data || !me || playRecordedRef.current) return;
    playRecordedRef.current = true;
    membersApi
      .recordWatch({ params: { episodeId: data.episode.id } })
      .catch(() => {
        playRecordedRef.current = false;
      });
  };

  return (
    <main className="mx-auto w-full min-w-0 max-w-4xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
      {data ? (
        <Link
          to="/seasons/$seasonId"
          params={{ seasonId: data.season.id }}
          className="text-sm text-muted hover:text-foreground"
        >
          ← {data.anime.title} · Season {data.season.seasonNumber}
        </Link>
      ) : (
        <Link to="/" className="text-sm text-muted hover:text-foreground">
          ← Back to catalog
        </Link>
      )}

      {error && (
        <Alert variant="danger" className="mt-5" role="alert">
          {toErrorMessage(error, "Failed to load the episode")}
        </Alert>
      )}
      {isLoading && <p className="mt-5 text-sm text-muted">Loading episode…</p>}

      {data && (
        <>
          <div className="mt-5 mb-5 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold">{episodeTitle}</h1>
            {data.episode.title && (
              <Badge variant="accent">
                Episode {data.episode.episodeNumber}
              </Badge>
            )}
            {video && (
              <Badge>{animeLanguageLabels[video.audioLanguage]} audio</Badge>
            )}
          </div>
          {video ? (
            <>
              <EpisodeVideoSelect
                videos={data.videos}
                selected={video}
                onChange={selectVideo}
              />
              {preferredLanguage &&
                video.audioLanguage !== preferredLanguage && (
                  <p className="mb-3 text-sm text-muted">
                    {animeLanguageLabels[preferredLanguage]} audio isn’t
                    available for this episode. Using{" "}
                    {animeLanguageLabels[video.audioLanguage]} audio.
                  </p>
                )}
              <VideoPlayer
                key={video.id}
                videoUrl={video.url}
                subtitles={data.subtitles}
                skipRanges={data.skipRanges}
                onPlaybackStart={recordPlaybackStart}
              />
              {me && (
                <p className="mt-3 text-xs text-muted">
                  Your recent watches are visible to other signed-in members.
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-muted">
              No video is available for this episode.
            </p>
          )}
          <EpisodeNavigation episode={data.episode} />
          <CommentsSection
            key={data.episode.id}
            episodeId={data.episode.id}
            signedIn={me === undefined ? undefined : me !== null}
          />
        </>
      )}
    </main>
  );
}

function EpisodeNavigation({ episode }: { episode: Episode }) {
  const { data } = useLoading(`season:${episode.seasonId}`, () =>
    catalogApi.getSeason({ params: { seasonId: episode.seasonId } }),
  );
  const episodes = data?.episodes;
  const index = episodes?.findIndex(({ id }) => id === episode.id) ?? -1;
  if (!episodes || index < 0) return null;

  const previous = episodes[index - 1];
  const next = episodes[index + 1];
  if (!previous && !next) return null;

  return (
    <nav aria-label="Episode navigation" className="mt-4 flex flex-wrap gap-2">
      {previous && (
        <Link
          to="/episodes/$episodeId"
          params={{ episodeId: previous.id }}
          className={buttonClasses("secondary")}
        >
          ← Previous episode ({previous.episodeNumber})
        </Link>
      )}
      {next && (
        <Link
          to="/episodes/$episodeId"
          params={{ episodeId: next.id }}
          className={`ml-auto ${buttonClasses()}`}
        >
          Next episode ({next.episodeNumber}) →
        </Link>
      )}
    </nav>
  );
}
