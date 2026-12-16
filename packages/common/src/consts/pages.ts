export const SSR_OUTLET = "<!--ssr-outlet-->";

export function isPagePath(path: string): boolean {
  return (
    path !== "/api" &&
    !path.startsWith("/api/") &&
    !path.startsWith("/assets/") &&
    !/\.[^/]+\/?$/.test(path)
  );
}