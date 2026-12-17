import type { EpisodeVideo } from "@anime-site/common";
import { Select } from "@/components/ui/Select";
import { formatBytes } from "@/lib/format";

export function EpisodeVideoSelect({
  episodeTitle,
  videos,
  selected,
  onChange,
}: {
  episodeTitle: string;
  videos: EpisodeVideo[];
  selected: EpisodeVideo;
  onChange: (video: EpisodeVideo) => void;
}) {
  if (videos.length < 2) return null;
  return (
    <label className="mb-3 grid gap-2 text-sm font-medium">
      Video file
      <Select
        value={selected.id}
        onChange={(event) => {
          const video = videos.find(({ id }) => id === event.target.value);
          if (video) onChange(video);
        }}
      >
        {videos.map((video) => (
          <option key={video.id} value={video.id}>
            {episodeTitle} {video.audioLanguage}
            {video.label ? ` (${video.label})` : ""} ·{" "}
            {formatBytes(video.sizeBytes)}
          </option>
        ))}
      </Select>
    </label>
  );
}
