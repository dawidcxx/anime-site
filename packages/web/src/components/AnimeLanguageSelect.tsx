import type { AnimeLanguage } from "@anime-site/common";
import { Select } from "@/components/ui/Select";

export const animeLanguageLabels = {
  JPY: "Japanese",
  eng: "English",
} satisfies Record<AnimeLanguage, string>;

export function AnimeLanguageSelect({
  value,
  onChange,
  disabled,
}: {
  value: AnimeLanguage;
  onChange: (language: AnimeLanguage) => void;
  disabled?: boolean;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      Anime language
      <Select
        value={value}
        onChange={(event) => onChange(event.target.value as AnimeLanguage)}
        disabled={disabled}
      >
        <LanguageOptions />
      </Select>
    </label>
  );
}

export function AudioLanguageSelect({
  value,
  seriesLanguage,
  onChange,
}: {
  value: AnimeLanguage | null;
  seriesLanguage: AnimeLanguage;
  onChange: (language: AnimeLanguage | null) => void;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      Audio language
      <Select
        value={value ?? ""}
        onChange={(event) =>
          onChange((event.target.value || null) as AnimeLanguage | null)
        }
      >
        <option value="">
          Use series language ({animeLanguageLabels[seriesLanguage]})
        </option>
        <LanguageOptions />
      </Select>
    </label>
  );
}

function LanguageOptions() {
  return Object.entries(animeLanguageLabels).map(([code, label]) => (
    <option key={code} value={code}>
      {label}
    </option>
  ));
}
