import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  redirect,
} from "@tanstack/react-router";
import { AdminLayout } from "./components/AdminLayout";
import { LibraryLayout } from "./components/LibraryLayout";
import { AdminAnimePage } from "./routes/AdminAnimePage";
import { AdminEpisodePage } from "./routes/AdminEpisodePage";
import { AdminLibraryPage } from "./routes/AdminLibraryPage";
import { AdminSeasonPage } from "./routes/AdminSeasonPage";
import { AdminVideosPage } from "./routes/AdminVideosPage";
import { CatalogPage } from "./routes/CatalogPage";
import { Components, Compositions, DesignPage } from "./routes/DesignPage";
import { EpisodePage } from "./routes/EpisodePage";
import { JobsPage } from "./routes/JobsPage";
import { ProfilePage } from "./routes/ProfilePage";
import { RegisterAnimePage } from "./routes/RegisterAnimePage";
import { SeasonPage } from "./routes/SeasonPage";
import { SnatcherJobPage } from "./routes/SnatcherJobPage";
import { SnatcherNewPage } from "./routes/SnatcherNewPage";
import { SnatcherSeedingPage } from "./routes/SnatcherSeedingPage";
import { UploadPage } from "./routes/UploadPage";

const rootRoute = createRootRoute({
  notFoundComponent: () => (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="mb-4 text-3xl font-bold">Page not found</h1>
      <Link to="/" className="text-primary">
        Back to app
      </Link>
    </main>
  ),
});

const libraryRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "library",
  component: LibraryLayout,
});

const homeRoute = createRoute({
  getParentRoute: () => libraryRoute,
  path: "/",
  component: CatalogPage,
});

const seasonRoute = createRoute({
  getParentRoute: () => libraryRoute,
  path: "seasons/$seasonId",
  component: function SeasonRoute() {
    const { seasonId } = seasonRoute.useParams();
    return <SeasonPage seasonId={seasonId} />;
  },
});

const episodeRoute = createRoute({
  getParentRoute: () => libraryRoute,
  path: "episodes/$episodeId",
  component: function EpisodeRoute() {
    const { episodeId } = episodeRoute.useParams();
    return <EpisodePage episodeId={episodeId} />;
  },
});

const profileRoute = createRoute({
  getParentRoute: () => libraryRoute,
  path: "profiles/$memberId",
  component: function ProfileRoute() {
    const { memberId } = profileRoute.useParams();
    return <ProfilePage memberId={memberId} />;
  },
});

const adminGroup = createRoute({
  getParentRoute: () => libraryRoute,
  id: "admin-tools",
  component: AdminLayout,
});

const adminRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "admin",
  component: AdminLibraryPage,
});

const adminAnimeRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "admin/anime/$animeId",
  component: function AdminAnimeRoute() {
    const { animeId } = adminAnimeRoute.useParams();
    return <AdminAnimePage animeId={animeId} />;
  },
});

const adminSeasonRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "admin/seasons/$seasonId",
  component: function AdminSeasonRoute() {
    const { seasonId } = adminSeasonRoute.useParams();
    return <AdminSeasonPage seasonId={seasonId} />;
  },
});

const adminEpisodeRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "admin/episodes/$episodeId",
  component: function AdminEpisodeRoute() {
    const { episodeId } = adminEpisodeRoute.useParams();
    return <AdminEpisodePage key={episodeId} episodeId={episodeId} />;
  },
});

const adminVideosRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "admin/videos",
  component: AdminVideosPage,
});

function uploadSearch(search: Record<string, unknown>): { seasonId?: string } {
  return {
    seasonId: typeof search.seasonId === "string" ? search.seasonId : undefined,
  };
}

const uploadRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "admin/upload",
  validateSearch: uploadSearch,
  component: function UploadRoute() {
    const { seasonId } = uploadRoute.useSearch();
    return <UploadPage key={seasonId} initialSeasonId={seasonId} />;
  },
});

function registerSearch(search: Record<string, unknown>): {
  animeId?: string;
  returnTo?: string;
  release?: string;
} {
  return {
    animeId: typeof search.animeId === "string" ? search.animeId : undefined,
    returnTo: typeof search.returnTo === "string" ? search.returnTo : undefined,
    release: typeof search.release === "string" ? search.release : undefined,
  };
}

const registerRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "admin/register",
  validateSearch: registerSearch,
  component: RegisterAnimePage,
});

const legacyUploadRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "upload",
  component: UploadPage,
});

const legacyRegisterRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "register",
  validateSearch: registerSearch,
  component: RegisterAnimePage,
});

const snatcherNewRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "snatcher/new",
  validateSearch: (search: Record<string, unknown>): { release?: string } => ({
    release: typeof search.release === "string" ? search.release : undefined,
  }),
  component: SnatcherNewPage,
});

const jobsRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "jobs",
  component: JobsPage,
});

const snatcherJobRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "jobs/$jobId",
  component: function SnatcherJobRoute() {
    const { jobId } = snatcherJobRoute.useParams();
    return <SnatcherJobPage jobId={jobId} />;
  },
});

const legacySnatcherJobsRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "snatcher/jobs",
  beforeLoad: () => {
    throw redirect({ to: "/jobs", replace: true });
  },
});

const legacySnatcherJobRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "snatcher/jobs/$jobId",
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/jobs/$jobId", params, replace: true });
  },
});

const snatcherSeedingRoute = createRoute({
  getParentRoute: () => adminGroup,
  path: "snatcher/seeding",
  component: SnatcherSeedingPage,
});

const designRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "design",
  component: DesignPage,
});

const designIndexRoute = createRoute({
  getParentRoute: () => designRoute,
  path: "/",
  component: Components,
});

const componentsRoute = createRoute({
  getParentRoute: () => designRoute,
  path: "components",
  component: Components,
});

const compositionsRoute = createRoute({
  getParentRoute: () => designRoute,
  path: "compositions",
  component: Compositions,
});

const routeTree = rootRoute.addChildren([
  libraryRoute.addChildren([
    homeRoute,
    seasonRoute,
    episodeRoute,
    profileRoute,
    adminGroup.addChildren([
      adminRoute,
      adminAnimeRoute,
      adminSeasonRoute,
      adminEpisodeRoute,
      adminVideosRoute,
      uploadRoute,
      registerRoute,
      legacyUploadRoute,
      legacyRegisterRoute,
      snatcherNewRoute,
      jobsRoute,
      snatcherJobRoute,
      legacySnatcherJobsRoute,
      legacySnatcherJobRoute,
      snatcherSeedingRoute,
    ]),
  ]),
  designRoute.addChildren([
    designIndexRoute,
    componentsRoute,
    compositionsRoute,
  ]),
]);

export function makeRouter() {
  return createRouter({ routeTree, notFoundMode: "root" });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof makeRouter>;
  }
}
