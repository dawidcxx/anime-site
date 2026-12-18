import { Link, Outlet } from "@tanstack/react-router";
import { useLoading } from "@/hooks/useLoading";
import { membersApi } from "@/lib/apis";
import { QuickFind } from "./QuickFind";
import { SignInLink } from "./SignInLink";

const activeLink = { className: "library-nav-active" };

export function LibraryLayout() {
  const { data: me } = useLoading("me", () => membersApi.me());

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
          </span>
        </Link>

        <nav
          aria-label="Main"
          className="flex flex-wrap gap-1 px-4 pb-3 sm:px-7 lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-1.5 lg:px-3 lg:pb-4"
        >
          <QuickFind />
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
              to="/admin"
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
                  d="M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Admin
            </Link>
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
          {me === null && (
            <SignInLink className="library-nav-link lg:mt-auto" />
          )}
        </nav>
      </header>

      <Outlet />
    </div>
  );
}
