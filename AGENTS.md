# AGENTS.md

## Dev server

Assume a dev server is already running at `http://localhost:5173` (Vite HMR) and the backend at `http://localhost:8080`. Prompt the user to run `bun run dev` if not.

Running `bun run dev` concurrently starts:

- `bun run dev:backend` — Hono API server on `:8080`
- `bun run dev:web` — Vite dev server (TSX served directly, HMR)
- `bun run dev:common` — watch-mode rebuild of `packages/common`

The Vite dev server proxies `/api` → `http://localhost:8080`.

## Live API

Use the API for live admin work. `ANIME_SITE_API_TOKEN` is a private bearer
credential; never print it or include it in a commit. Find routes and payloads
in `packages/common/src/api/`.

```sh
anime_api() {
  : "${ANIME_SITE_API_TOKEN:?API token is not set}"
  printf 'Authorization: Bearer %s\n' "$ANIME_SITE_API_TOKEN" |
    curl --fail-with-body --silent --show-error --header @- "$@"
}
anime_api https://anime.snailcats.party/api/me
anime_api https://anime.snailcats.party/api/admin/encode-jobs
# When asked to cancel a specific encode, use its ID from the jobs list:
anime_api -X DELETE "https://anime.snailcats.party/api/admin/encode-jobs/$ENCODE_JOB_ID"
```

## Adding a feature

If a brand new feature is requested, start by modeling the domain first (see `docs/domain-modeling-playbook.md`), then follow `docs/backend-feature-playbook.md` for wiring it into the backend.

## Routing and SSR

The TanStack Router tree in `packages/web/src/router.tsx` defines `/`, todo detail URLs, and the `/design` sandbox. Direct requests render the matching route into `packages/web/index.html` through `entry-server.tsx`. The browser hydrates it with `entry-client.tsx` and fetches todo data over `/api`.

Vite runs the renderer in development. In production, the backend serves the client build from `dist/public` and loads the renderer from `dist/ssr`.

## Frontend runtime config

All `VITE_*` environment variables are serialized into `window.__APP_CONFIG__` at HTML serve time.

- Development: the `render-pages` Vite plugin injects the prelude from `loadEnv`.
- Production: the backend injects the prelude into the template once at startup and renders the shell for each page request.
- Read values synchronously through `configService` in `packages/web/src/lib/config.ts`.
- Keys keep their `VITE_` names in the prelude.
- Never give a secret a `VITE_` prefix; every `VITE_*` value is sent to the browser.
