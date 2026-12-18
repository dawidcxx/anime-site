import {
  CATALOG_SEARCH_MAX_LENGTH,
  type SeasonSearchResult,
} from "@anime-site/common";
import { Link } from "@tanstack/react-router";
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { catalogApi } from "@/lib/apis";

type SearchResponse = {
  query: string;
} & ({ results: SeasonSearchResult[] } | { error: true });

export function QuickFind() {
  const isMac = useSyncExternalStore(
    subscribeToNothing,
    detectMacPlatform,
    () => false,
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const resultList = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [response, setResponse] = useState<SearchResponse>();
  const query = search.trim();
  const current = response?.query === query ? response : undefined;
  const results = current && "results" in current ? current.results : [];
  const message =
    query.length < 2
      ? "Search by anime title, romaji title, or season."
      : !current
        ? "Searching the catalog…"
        : "error" in current
          ? "Search couldn’t load. Try changing your search."
          : results.length === 0
            ? "No seasons found. Try another title or its romaji name."
            : `${results.length} ${results.length === 1 ? "season" : "seasons"} found`;

  const openSearch = useCallback(() => {
    const element = dialog.current;
    if (!element) return;
    if (!element.open) {
      setSearch("");
      setResponse(undefined);
      element.showModal();
      setOpen(true);
    }
    input.current?.focus();
  }, []);

  useEffect(() => {
    function onShortcut(event: globalThis.KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.altKey ||
        event.shiftKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "k"
      )
        return;
      event.preventDefault();
      openSearch();
    }
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [openSearch]);

  useEffect(() => {
    if (!open || query.length < 2) return;
    let active = true;
    const debounce = window.setTimeout(async () => {
      try {
        const { results } = await catalogApi.searchSeasons({
          query: { q: query },
        });
        if (active) setResponse({ query, results });
      } catch {
        if (active) setResponse({ query, error: true });
      }
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(debounce);
    };
  }, [open, query]);

  useEffect(() => {
    const element = dialog.current;
    const viewport = window.visualViewport;
    if (!open || !element || !viewport) return;
    function updateHeight() {
      element?.style.setProperty(
        "--quick-find-height",
        `${viewport?.height}px`,
      );
    }
    updateHeight();
    viewport.addEventListener("resize", updateHeight);
    return () => viewport.removeEventListener("resize", updateHeight);
  }, [open]);

  function onSearchKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (
      event.nativeEvent.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    const links = Array.from(resultList.current?.querySelectorAll("a") ?? []);
    const index = links.findIndex((link) => link === event.target);
    const fromInput = event.target === input.current;
    if ((!fromInput && index === -1) || links.length === 0) return;

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        links[index + 1]?.focus();
        break;
      case "ArrowUp":
        if (fromInput) break;
        event.preventDefault();
        (links[index - 1] ?? input.current)?.focus();
        break;
      case "Enter":
        if (!fromInput) break;
        event.preventDefault();
        links[0]?.click();
        break;
    }
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+K Control+K"
        onClick={openSearch}
        className="mb-1 flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-primary/30 bg-primary/10 px-3 text-left text-sm font-semibold text-primary transition-colors hover:border-primary/60 hover:bg-primary/15"
      >
        <SearchIcon />
        Quick Find
        <kbd className="ml-auto hidden rounded border border-primary/25 px-1.5 py-0.5 font-sans text-[0.65rem] font-normal whitespace-nowrap min-[64rem]:inline">
          {isMac ? "⌘ K" : "Ctrl K"}
        </kbd>
      </button>
      <dialog
        ref={dialog}
        closedby="any"
        aria-labelledby="quick-find-title"
        className="quick-find"
        onClose={() => setOpen(false)}
        onKeyDown={onSearchKeyDown}
      >
        <header className="shrink-0 border-b border-line px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-4 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="mb-1 text-[0.65rem] font-semibold tracking-[0.22em] text-primary uppercase">
                Anime library
              </p>
              <h2
                id="quick-find-title"
                className="font-serif text-3xl tracking-tight sm:text-4xl"
              >
                Quick Find
              </h2>
            </div>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="order-last min-h-11 cursor-pointer rounded-lg border border-line bg-background/50 px-3 text-sm text-muted hover:border-control hover:text-foreground"
            >
              Close
            </button>
          </div>
          <label className="mt-4 flex min-h-12 items-center gap-3 rounded-xl border border-control bg-background px-3 text-primary focus-within:border-primary">
            <SearchIcon />
            <span className="sr-only">
              Search anime, romaji titles, or seasons
            </span>
            <input
              ref={input}
              type="search"
              enterKeyHint="go"
              value={search}
              onChange={(event) => {
                const next = event.target.value;
                setSearch(next);
                if (next.trim() !== query) setResponse(undefined);
              }}
              maxLength={CATALOG_SEARCH_MAX_LENGTH}
              placeholder="Search"
              className="min-w-0 flex-1 self-stretch bg-transparent text-base text-foreground outline-none placeholder:text-muted focus-visible:outline-none"
            />
          </label>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6">
          <p role="status" className="mb-3 text-sm text-muted">
            {message}
          </p>
          <ul ref={resultList} className="grid gap-3 sm:gap-2">
            {results.map((result) => (
              <li key={result.seasonId}>
                <SeasonSearchTile
                  result={result}
                  onSelect={() => dialog.current?.close()}
                />
              </li>
            ))}
          </ul>
        </div>
        <footer className="hidden shrink-0 gap-4 border-t border-line bg-background/50 px-6 py-3 text-xs text-muted sm:flex">
          <span>
            <kbd className="text-primary">↑ ↓</kbd> Move
          </span>
          <span>
            <kbd className="text-primary">Enter</kbd> Open season
          </span>
          <span className="ml-auto">
            <kbd className="text-primary">Esc</kbd> Close
          </span>
        </footer>
      </dialog>
    </>
  );
}

function subscribeToNothing() {
  return () => {};
}

function detectMacPlatform() {
  const nav = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };
  const platform = nav.userAgentData?.platform ?? nav.platform;
  return /mac|iphone|ipad|ipod/i.test(platform);
}

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      className="size-4 shrink-0"
    >
      <circle cx="10.5" cy="10.5" r="5.75" />
      <path d="m15 15 4 4" strokeLinecap="round" />
    </svg>
  );
}

function SeasonSearchTile({
  result,
  onSelect,
}: {
  result: SeasonSearchResult;
  onSelect: () => void;
}) {
  return (
    <Link
      to="/seasons/$seasonId"
      params={{ seasonId: result.seasonId }}
      onClick={onSelect}
      className="quick-find-tile group relative isolate flex min-h-36 items-end overflow-hidden rounded-xl border border-line px-4 py-3.5 text-white transition-colors hover:border-primary focus-visible:border-primary focus-visible:outline-offset-0 sm:min-h-24 sm:items-center"
    >
      <img
        src={result.bannerImageUrl ?? result.coverImageUrl}
        alt=""
        decoding="async"
        className={`quick-find-art ${result.bannerImageUrl ? "" : "quick-find-cover"}`}
      />
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-[0.65rem] font-semibold tracking-[0.16em] text-primary uppercase">
          Season {result.seasonNumber}
        </p>
        <p className="line-clamp-2 text-lg leading-tight font-semibold wrap-anywhere">
          {result.animeTitle}
        </p>
        {result.seasonTitle && (
          <p className="mt-1 truncate text-sm text-white/80">
            {result.seasonTitle}
          </p>
        )}
      </div>
      <span
        aria-hidden="true"
        className="ml-3 grid size-8 shrink-0 place-items-center rounded-full border border-white/25 bg-black/35 text-lg group-hover:border-primary group-hover:text-primary"
      >
        →
      </span>
    </Link>
  );
}
