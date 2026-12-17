import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { Alert } from "@/components/ui/Alert";
import { useLoading } from "@/hooks/useLoading";
import { membersApi, snatcherApi } from "@/lib/apis";
import { toErrorMessage } from "@/lib/media";

const activeLink = { className: "library-nav-active" };

export function AdminLayout() {
  const {
    data: me,
    error,
    isLoading,
  } = useLoading("me", () => membersApi.me());

  if (me?.isUploader) return <AdminWorkspace />;

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-8">
      <h1 className="mb-4 text-3xl font-semibold">Admin</h1>
      {isLoading ? (
        <p className="text-sm text-muted" role="status">
          Checking access…
        </p>
      ) : (
        <Alert variant="danger" role="alert">
          {error
            ? toErrorMessage(error, "Failed to check admin access")
            : "Only the configured uploader can access Admin."}
        </Alert>
      )}
    </main>
  );
}

function AdminWorkspace() {
  const { data: snatcher } = useLoading("snatcher:status", () =>
    snatcherApi.status(),
  );
  const { pathname } = useLocation();
  const inLibrary =
    pathname === "/admin" ||
    pathname.startsWith("/admin/anime/") ||
    pathname.startsWith("/admin/seasons/") ||
    pathname.startsWith("/admin/episodes/");

  return (
    <div className="min-w-0">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto max-w-6xl px-5 pt-5 pb-3 sm:px-8">
          <p className="text-xs font-semibold tracking-widest text-primary uppercase">
            Admin
          </p>
          <nav
            aria-label="Admin"
            className="mt-2 flex flex-wrap items-center gap-1"
          >
            <Link
              to="/admin"
              className={`library-nav-link ${inLibrary ? "library-nav-active" : ""}`}
              activeOptions={{ exact: true }}
            >
              Library
            </Link>
            <Link
              to="/admin/register"
              className="library-nav-link"
              activeProps={activeLink}
            >
              Register anime
            </Link>
            <Link
              to="/admin/upload"
              className="library-nav-link"
              activeProps={activeLink}
            >
              Upload episode
            </Link>
            {snatcher && snatcher.state !== "disabled" && (
              <>
                <Link
                  to="/snatcher/new"
                  className="library-nav-link"
                  activeProps={activeLink}
                >
                  Snatcher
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
              </>
            )}
          </nav>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
