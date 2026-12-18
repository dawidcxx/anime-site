# Fullstack Vite Template

Opinionated template on how to start a Vite + Bun backend project. Optimized for resource efficiency and security.

## Features

- Full-stack with full BE/FE separation
- Excellent security
- Sub-100MB production Docker image
- Small package count
- Workspaces without third-party tool bloat
- TanStack Router with server-rendered page shells and client-side API requests
- Synchronous runtime config for `VITE_*` variables, no frontend rebuild required

## How to use

### Init

- This is a template repository. Clone it using the "Use this Template" button on GitHub and pull it locally.
- Rename the repo with the included init script `bun run init.js`.
- Afterwards, you can delete the script `rm init.js`.
- (Recommended) Have [nix](https://nixos.org/download/) and [direnv](https://github.com/direnv/direnv) set up.

### Development

- Run background services: `cd docker && docker compose up -d`
- Install dependencies: `bun install`
- Run in development mode: `bun run dev`

For a full local browser preview (including uploads), run
`docker compose -f docker/docker-compose.yml --profile full up -d --build app`
and point the browser MCP at `http://localhost:6663`. The preview uses a local
uploader identity and persists uploads alongside its local database.

For the optional snatcher process, see [Snatcher service](docs/snatcher.md).

#### OpenID Connect provider

The local Compose stack starts [Mock OAuth2 Server](https://github.com/navikt/mock-oauth2-server) with an interactive login page for test users. For clients running on the host, use:

- Issuer: `http://127.0.0.1:6662/default`
- Discovery: [OpenID configuration](http://127.0.0.1:6662/default/.well-known/openid-configuration)

Use the mock issuer only for local development.

### Deployment

- On pushes to `main`, the image workflow publishes the application to `ghcr.io/$username/$repo_name:latest`.
- The catalog, published media, and comments are public. The backend uses OIDC for posting comments, saving watch history, viewing profiles, and accessing uploader tools. Without the five settings below, local development uses a local identity. Setting any of them requires all five:
  - `OIDC_ISSUER_URL` — HTTPS issuer URL.
  - `OIDC_PUBLIC_ORIGIN` — HTTPS origin where visitors reach the app. Register its `/oauth2/callback` URL with the provider.
  - `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET` — confidential OIDC client credentials.
  - `OIDC_SESSION_SECRET` — random secret of at least 32 characters used to sign cookies.
- By default the following env variables take effect:
  - `PORT` - the http port to bind to, defaults to `8080`
  - `DATABASE_URL` - a running postgres instance
  - `CORS_ORIGINS` (optional) - use if your app serves as a API for other webapps
  - `VITE_*` (optional) - public frontend config injected into the HTML prelude at runtime

## Key commands

- **Start local services** `cd docker && docker compose up -d`
- **Install packages** `bun install`
- **Run development server** `bun run dev`
- **Run tests** `bun test`
- **Format and sort imports** `bun fmt` (requires Bun 1.4.5 or newer)
- **Lint and apply safe fixes** `bun lint`
- **Check without changing files** `bun fmt --check` and `bun run lint:check`

## Project Structure

This template uses a monorepo setup with bun workspaces:

- `packages/backend/`: Bun + Hono.js API server with Drizzle ORM, migrations, and example todos feature
- `packages/common/`: Shared TypeScript utilities, DTOs, and Valibot schemas for API contracts
- `packages/web/`: Vite SPA with React, TailwindCSS, and SWR for data fetching

## Runtime config

Any `VITE_*` environment variable is available synchronously in the browser through `configService`:

```ts
import { configService } from "@/lib/config";

const apiUrl = configService.get("VITE_API_URL");
```

In development, Vite injects the values into `window.__APP_CONFIG__` while serving HTML. In production, the backend injects them into the HTML template once at startup. Changing a `VITE_*` value only requires restarting the backend, not rebuilding the frontend.

Never use a `VITE_` prefix for secrets: every `VITE_*` value is sent to the browser.
