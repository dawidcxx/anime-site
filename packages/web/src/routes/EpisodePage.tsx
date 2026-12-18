import { type Uuid, uuidFromString } from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { animeLanguageLabels } from "@/components/AnimeLanguageSelect";
import { CommentsSection } from "@/components/CommentsSection";
import { EpisodeVideoSelect } from "@/components/EpisodeVideoSelect";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { VideoPlayer } from "@/components/VideoPlayer";
import { useLoading } from "@/hooks/useLoading";
import { catalogApi, membersApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";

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
  const video =
    data?.videos.find(({ id }) => id === selectedId) ??
    data?.videos.find(({ url }) => url === data.episode.videoUrl) ??
    data?.videos[0];
  const episodeTitle =
    data?.episode.title ?? `Episode ${data?.episode.episodeNumber}`;

  useEffect(() => {
    playRecordedRef.current = false;
  }, [episodeId]);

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
                episodeTitle={episodeTitle}
                videos={data.videos}
                selected={video}
                onChange={(video) => setSelectedId(video.id)}
              />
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
