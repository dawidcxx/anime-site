import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
} from "@tanstack/react-router";
import { Components, Compositions, DesignPage } from "./routes/DesignPage";
import { TodosPage } from "./routes/TodosPage";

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
  component: TodosPage,
});

const todoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "$todoId",
  component: function TodoRoute() {
    const { todoId } = todoRoute.useParams();
    return <TodosPage selectedTodoId={todoId} />;
  },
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
  todoRoute,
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