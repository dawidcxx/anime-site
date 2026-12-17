import type { SnatcherStatus } from "@anime-site/common";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useLoading } from "@/hooks/useLoading";
import { membersApi, snatcherApi } from "@/lib/apis";

const activeLink = { className: "library-nav-active" };

export function LibraryLayout() {
  const { data: me } = useLoading("me", () => membersApi.me());
  const location = useLocation();
  const onSnatcherPath = location.pathname.startsWith("/snatcher");
  const [snatcherOpen, setSnatcherOpen] = useState(onSnatcherPath);
  const { data: snatcherStatus } = useLoading(
    me?.isUploader ? "snatcher:status" : "snatcher:status:hidden",
    () =>
      me?.isUploader
        ? snatcherApi.status()
        : Promise.resolve<SnatcherStatus>({ state: "disabled" }),
  );
  const showSnatcher = Boolean(
    me?.isUploader && snatcherStatus && snatcherStatus.state !== "disabled",
  );

  useEffect(() => {
    if (onSnatcherPath) setSnatcherOpen(true);
  }, [onSnatcherPath]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
      <header className="library-sidebar lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto">
        <Link
          to="/"
          className="mx-5 flex w-fit items-center gap-3 py-4 sm:mx-8 lg:mx-5 lg:py-7"
        >
          <img src="/favicon.svg" alt="" width={40} height={40} />
          <span>
            <span className="block font-semibold tracking-tight">
              Anime Library
            </span>
            <span className="hidden text-xs text-muted lg:block">
              Private library
            </span>
          </span>
        </Link>

        <nav
          aria-label="Main"
          className="flex flex-wrap gap-1 px-4 pb-3 sm:px-7 lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-1.5 lg:px-3 lg:pb-4"
        >
          <Link
            to="/"
            className="library-nav-link"
            activeProps={activeLink}
            activeOptions={{ exact: true }}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="size-4 shrink-0"
            >
              <rect x="3.5" y="5" width="17" height="14" rx="2" />
              <path d="M8 5v14m8-14v14M3.5 10h4.5m8 0h4.5m-17 4h4.5m8 0h4.5" />
            </svg>
            Catalog
          </Link>
          {me?.isUploader && (
            <Link
              to="/upload"
              className="library-nav-link"
              activeProps={activeLink}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="size-4 shrink-0"
              >
                <path
                  d="M12 16V4m-4.5 4.5L12 4l4.5 4.5M4.5 15v4a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Upload episode
            </Link>
          )}
          {showSnatcher && (
            <div>
              <button
                type="button"
                className="library-nav-link w-full justify-between"
                aria-expanded={snatcherOpen}
                onClick={() => setSnatcherOpen((open) => !open)}
              >
                <span className="flex items-center gap-2.5">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    className="size-4 shrink-0"
                  >
                    <path
                      d="M12 3v12m0 0-4-4m4 4 4-4M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Snatcher
                </span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className={`size-3.5 shrink-0 transition-transform ${
                    snatcherOpen ? "rotate-90" : ""
                  }`}
                >
                  <path
                    d="m9 6 6 6-6 6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              {snatcherOpen && (
                <div className="mt-1 ml-4 flex flex-col gap-0.5 border-l border-line pl-2">
                  <Link
                    to="/snatcher/new"
                    className="library-nav-link"
                    activeProps={activeLink}
                  >
                    New
                  </Link>
                  <Link
                    to="/snatcher/jobs"
                    className="library-nav-link"
                    activeProps={activeLink}
                  >
                    Jobs
                  </Link>
                  <Link
                    to="/snatcher/seeding"
                    className="library-nav-link"
                    activeProps={activeLink}
                  >
                    Seeding
                  </Link>
                </div>
              )}
            </div>
          )}
          {me && (
            <Link
              to="/profiles/$memberId"
              params={{ memberId: me.member.id }}
              className="library-nav-link lg:mt-auto"
              activeProps={activeLink}
            >
              <span
                aria-hidden="true"
                className="grid size-5 shrink-0 place-items-center rounded-full bg-primary/15 text-[0.65rem] font-semibold text-primary lg:size-8 lg:text-xs"
              >
                {Array.from(me.member.displayName.trim())[0]?.toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="hidden truncate font-medium lg:block">
                  {me.member.displayName}
                </span>
                <span className="lg:block lg:text-xs lg:text-muted">
                  My profile
                </span>
              </span>
            </Link>
          )}
        </nav>
      </header>

      <Outlet />
    </div>
  );
}