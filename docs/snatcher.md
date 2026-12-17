# Snatcher service

The same backend image runs in two modes. The default process owns users, the
catalog, Postgres and the public API. `bun run main.js --snatcher` starts the
Snatcher service: an internal authenticated HTTP API plus a Transmission daemon
for downloading and seeding Nyaa releases. It does not need Postgres,
migrations, the frontend or application authentication.

The app initiates all requests. Public Snatcher endpoints require the existing
uploader permission.

## Local preview

From the repository root, build the image once and use it for both processes:

```sh
export SNATCHER_TOKEN="$(openssl rand -hex 32)"
docker compose -f docker/docker-compose.yml --profile full build app
docker compose -f docker/docker-compose.yml -f docker/snatcher.yml --profile full up -d app snatcher
curl http://127.0.0.1:6663/api/snatcher/status
```

Expect `{"state":"connected"}` once both processes are up. The override shares
a persistent `snatcher_data` volume and gives the Snatcher service its own
egress network (`egress`) in addition to the private `control` network. The app
mounts only the completed downloads read-only at `/data/snatcher/downloads`.
No Snatcher control port is published.

The image contains `ffmpeg` and `ffprobe` for publishing snatched videos and
extracting text subtitle tracks, and `transmission-daemon` for torrent
transfers.

## Runtime configuration

App:

- `SNATCHER_URL` — optional internal base URL. When absent the app reports
  `disabled` and does not start a job polling timer.
- `SNATCHER_TOKEN` — shared bearer token, at least 32 characters.
- `SNATCHER_DOWNLOAD_ROOT` — read-only filesystem root containing completed
  downloads; defaults to `<SNATCHER_DATA_ROOT>/downloads`.
- `FFMPEG_PATH` / `FFPROBE_PATH` — optional executable overrides.

Snatcher service:

- `SNATCHER_TOKEN` — required shared bearer token.
- `SNATCHER_DATA_ROOT` — persistent state, torrent cache, Transmission config
  and the default download/incomplete directories.
- `SNATCHER_DOWNLOAD_ROOT` — root for per-info-hash download directories.
- `SNATCHER_TRANSMISSION_RPC_PORT` — loopback-only Transmission RPC port
  (default `19091`).
- `SNATCHER_PEER_PORT` — torrent peer port (default `51413`).

The Snatcher service persists its job-to-release associations and torrent
metadata in `state.json`, caches inspected `.torrent` files, and lets
Transmission persist resume data. Stopping seeding removes the torrent from
Transmission without deleting its files or library-published episodes.

## User flow

- **Catalog → Register anime** creates an anime without uploading video, and
  optionally creates its first season. **Add season** on an anime adds a season
  standalone.
- **Snatcher → New** accepts a `https://nyaa.si/view/<id>` link or another
  Nyaa release link, inspects the `.torrent` manifest, and lets the uploader
  choose a destination:
  - **Episode** — one source video to one episode.
  - **Series** — selected batch files mapped across one or more seasons.
  - **Episode range** — consecutive episodes in one season.
- The full torrent is downloaded so it can be seeded. The confirmed mapping is
  stored as the job's assignments; filename guesses are only suggestions.
- **Jobs** tracks queued → downloading → processing → publishing → published,
  plus failed/cancelled, and shows per-episode results. Retry resets failed
  steps; cancel releases reserved destinations without deleting published
  episodes or torrent files.
- **Seeding** lists torrents deduplicated by info hash with progress, uploaded
  bytes, ratio, peers and related jobs. Uploaders can pause, resume or stop
  seeding. Stopped torrents stay in the list for context.

## App API

All endpoints are under `/api` and require the configured uploader:

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/snatcher/status` | `disabled`, `connected`, or `unavailable` |
| POST | `/snatcher/releases/inspect` | Validate a Nyaa link and return release metadata/files |
| GET | `/snatcher/jobs` | List jobs |
| GET | `/snatcher/jobs/:jobId` | Get a job with assignments |
| POST | `/snatcher/jobs` | Create a persistent job and reserve destinations |
| POST | `/snatcher/jobs/:jobId/cancel` | Cancel unfinished job and release reservations |
| POST | `/snatcher/jobs/:jobId/retry` | Retry failed download/publication steps |
| GET | `/snatcher/torrents` | List tracked torrents and seeding stats |
| POST | `/snatcher/torrents/:infoHash/pause` | Pause seeding/downloading |
| POST | `/snatcher/torrents/:infoHash/resume` | Resume a paused torrent |
| POST | `/snatcher/torrents/:infoHash/stop` | Stop seeding; keep files and history |

The approved mapping types live in `packages/common/src/domain/snatcher/`
using the same valibot `variant("type", ...)` pattern as `patient-history`.
`SnatchTarget` has `episode`, `series`, and `episodeRange` variants; each
assignment records an exact source file index and destination season/episode.
The app validates coverage and conflicts, checks the catalog, and reserves
destinations transactionally. At publication it rechecks episode conflicts
before inserting episodes, converts media to browser-friendly MP4, extracts
text subtitles to WebVTT, attaches them, and links the published episode.

The browser only talks to the app. The app's `SnatcherClient` talks to the
internal API at `SNATCHER_URL`:

- `GET /internal/v1/snatcher/status`
- `POST /internal/v1/snatcher/releases/inspect`
- `PUT /internal/v1/snatcher/jobs/:jobId`
- `GET /internal/v1/snatcher/transfers/:infoHash`
- `GET /internal/v1/snatcher/torrents`
- `POST /internal/v1/snatcher/torrents/:infoHash/{pause,resume,stop}`

Internal requests use `Authorization: Bearer <SNATCHER_TOKEN>` with a short
timeout. A Snatcher outage leaves active jobs in their current state; progress
is unknown, not failed, until the service returns.

## Deployment notes

On geekombox, `anime-site` and `anime-site-snatcher` share the
`ghcr.io/dawidcxx/anime-site:oidc` local image. The Snatcher container uses host
networking for peer connectivity, binds its control API and Transmission RPC
to loopback, stores state under `/var/lib/anime-site/snatcher`, and mounts only
the downloads subdirectory read-only into the app. The shared token is stored
in the `anime-snatcher-token` SOPS secret.

## Limitations

- Processing converts incompatible video codecs with FFmpeg and may take time;
  there is no hardware transcoding queue yet.
- Subtitle extraction supports text subtitle codecs (`ass`, `ssa`, `srt`,
  `subrip`, `mov_text`, `webvtt`, `text`); bitmap subtitles are not converted.
- The app converts the full selected video into library storage rather than
  hard-linking, so seeding originals remain independent.
