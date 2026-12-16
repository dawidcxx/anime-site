import { Link } from "@tanstack/react-router";
import { useLoading } from "@/hooks/useLoading";
import { membersApi } from "@/lib/apis";

export function AppHeader() {
  const { data: me } = useLoading("me", () => membersApi.me());

  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <Link to="/" className="flex items-center gap-3 font-semibold">
          <span
            aria-hidden="true"
            className="grid size-8 place-items-center rounded-lg border border-primary/30 bg-primary/10 text-primary"
          >
            ◆
          </span>
          anime-site
        </Link>
        <nav
          aria-label="Main"
          className="flex flex-wrap items-center gap-4 text-sm"
        >
          <Link
            to="/"
            className="text-muted hover:text-foreground"
            activeProps={{ className: "text-foreground font-medium" }}
            activeOptions={{ exact: true }}
          >
            Catalog
          </Link>
          {me?.isUploader && (
            <Link to="/upload" className="text-muted hover:text-foreground">
              Upload episode
            </Link>
          )}
          {me && (
            <Link
              to="/profiles/$memberId"
              params={{ memberId: me.member.id }}
              className="text-muted hover:text-foreground"
            >
              {me.member.displayName}
            </Link>
          )}
          <Link to="/design" className="text-muted hover:text-foreground">
            Design
          </Link>
        </nav>
      </div>
    </header>
  );
}