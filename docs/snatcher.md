# Snatcher service

The same backend image runs twice. The default process owns users, the catalog,
Postgres and the public API. `bun run main.js --snatcher` starts only the
internal snatcher server. The app initiates all requests; the snatcher needs
neither a callback URL nor access to Postgres.

## Local preview

From the repository root, build the image once and use it for both processes:

```sh
export SNATCHER_TOKEN="$(openssl rand -hex 32)"
docker compose -f docker/docker-compose.yml --profile full build app
docker compose -f docker/docker-compose.yml -f docker/snatcher.yml --profile full up -d app snatcher
curl http://127.0.0.1:6663/api/snatcher/status
```

Expect `{"state":"connected"}` once both processes are up. The preview uses
the local uploader identity. The override creates an internal control network
and publishes no snatcher port. It deliberately provides no external route.
Attach the deployment-specific egress network to **only the snatcher** when
transfers are implemented. Keep the control listener private to the app.

## Current protocol

`GET /api/snatcher/status` requires the configured uploader. The app's
`SnatcherClient` calls `GET /internal/v1/snatcher/status` at `SNATCHER_URL`
with `Authorization: Bearer <SNATCHER_TOKEN>`. Use the same random token on
both processes. Keep it out of browser configuration.

| State | Meaning |
| --- | --- |
| `disabled` | The app has no `SNATCHER_URL`. |
| `connected` | The snatcher returned `{"service":"snatcher"}`. |
| `unavailable` | Configuration, authentication, transport or response validation failed, or the three-second deadline elapsed. |

This checks communication only. It does not contact Nyaa or test peer connectivity.

## Next protocol extension (proposed)

Model a snatch as a long-lived job, not an open HTTP request:

1. The app allocates a job UUID and records the catalog association. Send
   `PUT /internal/v1/snatches/{id}` with a numeric Nyaa release ID. The
   snatcher resolves it against `nyaa.si` itself; the caller supplies no URL
   or filesystem path.
2. The snatcher persists the job before acknowledging it. Retrying the same
   UUID and release returns the existing job; a different release conflicts.
   Deduplicate underlying transfers by torrent info hash.
3. The app polls `GET /internal/v1/snatches/{id}` for `queued`, `downloading`,
   `seeding`, `stopped` or `failed`, plus progress. A lost connection means
   status is unknown, not that the transfer failed.
4. Keep payloads and resume data on persistent snatcher storage. Catalog
   import must leave the seeding copy intact. Stopping a job should not
   delete files or interrupt another job sharing the same transfer.
