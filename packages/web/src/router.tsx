import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
} from "@tanstack/react-router";
import { CatalogPage } from "./routes/CatalogPage";
import { Components, Compositions, DesignPage } from "./routes/DesignPage";
import { EpisodePage } from "./routes/EpisodePage";
import { ProfilePage } from "./routes/ProfilePage";
import { SeasonPage } from "./routes/SeasonPage";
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

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: CatalogPage,
});

const seasonRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "seasons/$seasonId",
  component: function SeasonRoute() {
    const { seasonId } = seasonRoute.useParams();
    return <SeasonPage seasonId={seasonId} />;
  },
});

const episodeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "episodes/$episodeId",
  component: function EpisodeRoute() {
    const { episodeId } = episodeRoute.useParams();
    return <EpisodePage episodeId={episodeId} />;
  },
});

const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "profiles/$memberId",
  component: function ProfileRoute() {
    const { memberId } = profileRoute.useParams();
    return <ProfilePage memberId={memberId} />;
  },
});

const uploadRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "upload",
  component: UploadPage,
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
  homeRoute,
  seasonRoute,
  episodeRoute,
  profileRoute,
  uploadRoute,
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