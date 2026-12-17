import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
} from "@tanstack/react-router";
import { LibraryLayout } from "./components/LibraryLayout";
import { CatalogPage } from "./routes/CatalogPage";
import { Components, Compositions, DesignPage } from "./routes/DesignPage";
import { EpisodePage } from "./routes/EpisodePage";
import { ProfilePage } from "./routes/ProfilePage";
import { RegisterAnimePage } from "./routes/RegisterAnimePage";
import { SeasonPage } from "./routes/SeasonPage";
import { SnatcherJobPage } from "./routes/SnatcherJobPage";
import { SnatcherJobsPage } from "./routes/SnatcherJobsPage";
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

const uploadRoute = createRoute({
  getParentRoute: () => libraryRoute,
  path: "upload",
  component: UploadPage,
});

const registerRoute = createRoute({
  getParentRoute: () => libraryRoute,
  path: "register",
  validateSearch: (
    search: Record<string, unknown>,
  ): { animeId?: string; returnTo?: string; release?: string } => ({
    animeId:
      typeof search.animeId === "string" ? search.animeId : undefined,
    returnTo:
      typeof search.returnTo === "string" ? search.returnTo : undefined,
    release:
      typeof search.release === "string" ? search.release : undefined,
  }),
  component: RegisterAnimePage,
});

const snatcherNewRoute = createRoute({
  getParentRoute: () => libraryRoute,
  path: "snatcher/new",
  validateSearch: (search: Record<string, unknown>): { release?: string } => ({
    release:
      typeof search.release === "string" ? search.release : undefined,
  }),
  component: SnatcherNewPage,
});

const snatcherJobsRoute = createRoute({
  getParentRoute: () => libraryRoute,
  path: "snatcher/jobs",
  component: SnatcherJobsPage,
});

const snatcherJobRoute = createRoute({
  getParentRoute: () => libraryRoute,
  path: "snatcher/jobs/$jobId",
  component: function SnatcherJobRoute() {
    const { jobId } = snatcherJobRoute.useParams();
    return <SnatcherJobPage jobId={jobId} />;
  },
});

const snatcherSeedingRoute = createRoute({
  getParentRoute: () => libraryRoute,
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
    uploadRoute,
    registerRoute,
    snatcherNewRoute,
    snatcherJobsRoute,
    snatcherJobRoute,
    snatcherSeedingRoute,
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
