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
  if (videos.length < 2) {
    return (
      <div className="grid gap-1.5">
        <span className="text-xs font-medium text-muted">Audio</span>
        <span className="flex min-h-10 items-center text-sm font-medium">
          {animeLanguageLabels[selected.audioLanguage]}
        </span>
      </div>
    );
  }
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="text-xs font-medium text-muted">Audio</span>
      <Select
        value={selected.id}
        onChange={(event) => {
          const video = videos.find(({ id }) => id === event.target.value);
          if (video) onChange(video);
        }}
      >
        {videos.map((video) => {
          const hasAlternatives = videos.some(
            (other) =>
              other.id !== video.id &&
              other.audioLanguage === video.audioLanguage,
          );
          return (
            <option key={video.id} value={video.id}>
              {animeLanguageLabels[video.audioLanguage]}
              {video.label ? ` · ${video.label}` : ""}
              {hasAlternatives ? ` · ${formatBytes(video.sizeBytes)}` : ""}
            </option>
          );
        })}
      </Select>
    </label>
  );
}
