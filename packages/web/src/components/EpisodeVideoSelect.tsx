import type { EpisodeVideo } from "@anime-site/common";
import { animeLanguageLabels } from "@/components/AnimeLanguageSelect";
import { Select } from "@/components/ui/Select";
import { formatBytes } from "@/lib/format";

export function EpisodeVideoSelect({
  videos,
  selected,
  onChange,
}: {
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
            {animeLanguageLabels[video.audioLanguage]}
            {video.label ? ` (${video.label})` : ""} ·{" "}
            {formatBytes(video.sizeBytes)}
          </option>
        ))}
      </Select>
    </label>
  );
}
