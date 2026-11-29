# YouTube official API export

The default path for raw Analytics. A separate read-only CLI, not a Chrome extension feature. It produces structured responses, not screenshots or rendered text. Automated tests use synthetic fixtures, not real channels or credentials. Do not point it at someone else’s channel.

## Run

Requires Node.js 22+ and a personal Google Cloud project. Enable YouTube Data API v3 and YouTube Analytics API; enable YouTube Reporting API only for optional bulk reports. Configure the consent screen for your personal account (add it as a test user if the app is in Testing), and create an OAuth client of type **Desktop app**. Save the downloaded JSON privately on your Mac, outside any repository (e.g. `~/Library/Application Support/Studio Export/oauth-client.json`). The CLI opens Google in your default browser on macOS/Linux. Choose the account that manages the channel. It requests only:

- `https://www.googleapis.com/auth/youtube.readonly`
- `https://www.googleapis.com/auth/yt-analytics.readonly`

The browser returns an authorization code over IPv4 loopback. The CLI uses PKCE, checks state and granted scopes, and exchanges the code only with Google. The short-lived access token stays in memory; no refresh token, cookies or CLI credentials are stored. Open your local client file via `--client`; never paste it into chat. For details see [Google’s desktop OAuth guide](https://developers.google.com/identity/protocols/oauth2/native-app).

```sh
node tools/youtube-api/cli.mjs --catalog
node tools/youtube-api/cli.mjs --client "$HOME/Downloads/client_secret_…json"
node tools/youtube-api/cli.mjs --from 2026-01-01 --to 2026-06-30
```

If only one channel is returned by Google the CLI selects it; use `--channel UC…` for more than one. By default the requested range is 90 inclusive days through yesterday (UTC); supply `--from` and `--to` for a different range. The output is a new dated folder in `~/YouTube private exports` by default. For an explicitly provided short-lived access token, the existing `YOUTUBE_ACCESS_TOKEN` mode remains available (never put token literals in shell history).

Add `--reporting` to check the authorized channel’s available report types and read **existing** supported bulk jobs. The manifest separates available-but-not-scheduled report types from types that YouTube did not list. If a Reach job is absent, configure it with an appropriate owner-authorized Google Reporting workflow separately; this runner never creates one. Newly configured jobs do not imply full historical backfill. A request budget of 2,000 includes pagination and retry attempts. Set a higher or lower explicit budget with `--max-requests N` (1–20,000). Exit 2 means there is a partial export to inspect; exit 1 means no export was published. Ownership is required even for public channels.

## Files and provenance

- `data/`: channel resource selected from authenticated `channels.list(mine=true)`; paged uploads playlist; per-video metadata in batches of 50 and only after ownership verification. The manifest records IDs that were present in uploads but lack verified owned metadata. Deleted, hidden or inaccessible metadata or Analytics are not silently replaced.
- `analytics/`: untouched successful Analytics response JSON, including API columns, types and rows. Query IDs, date parameters, page filenames, raw row counts, errors, and observed day ranges when the response contains a `day` column are in `manifest.json`. Channel and video scopes are separate. Daily queries are split at 365 days; non-daily percentages and aggregates are not split or averaged.
- `reporting/`: unmodified, UTF-8 CSV files from supported jobs already available to this OAuth channel. Every data row must contain the selected channel ID. Metadata includes file ID, job type, timestamps and the column names. Report download URLs are never written. The date filter includes resources whose start timestamp falls in the corresponding requested UTC interval; it does not pretend to crop an entire server-produced file. Retained revisions may overlap; do not sum them.
- `manifest.json`: actual versus expected requests, per-query status, ownership gaps, omitted/unconfigured bulk types and source refs. An empty response is not zero. Local response caps (16 MiB JSON, 32 MiB CSV), storage budget (1 GiB of data) and request budget surface explicitly rather than skipping silently.

- `studio-export-per-ai.json`: a single convenient copy of the coverage and source data, created by default up to 25 MiB. Original report files are always retained; use `--no-bundle` to skip it.

Folders are private on the local filesystem by default (0700 / 0600 on Unix). Treat the output as private, review it before sending it to an AI, and follow [YouTube API Services Developer Policies](https://developers.google.com/youtube/terms/developer-policies).

## Report coverage

| Report | Scope | Contents |
| --- | --- | --- |
| Overview and daily | Channel and verified videos | views, engaged views, watch time, average duration/percentage, engagement, subscriptions and playlist adds/removes |
| Traffic | Channel and verified videos | documented traffic-source-type breakdown |
| Devices | Channel and verified videos | device and OS |
| Countries | Channel and verified videos | country breakdown |
| Demographics | Channel and verified videos | age group and gender proportions; privacy thresholds may limit or suppress them |
| Subscribed status | Channel and verified videos | documented playback breakdown and core usage metrics |
| Retention | Each verified video | elapsed video progress, audience watch ratio, relative retention and supported segment statistics |
| Optional Reporting | Existing supported jobs | bulk CSV (including Reach thumbnail impressions and CTR when `channel_reach_basic_a1` / `channel_reach_combined_a1` files exist) |

Official documentation: [owned channels](https://developers.google.com/youtube/data/reference/rest/v3/channels/list), [uploads](https://developers.google.com/youtube/data/reference/rest/v3/playlistItems/list), [video metadata](https://developers.google.com/youtube/data/reference/rest/v3/videos/list), [Analytics query contract](https://developers.google.com/youtube/analytics/reference/reports/query), [valid report combinations](https://developers.google.com/youtube/analytics/channel_reports), [bulk job availability and files](https://developers.google.com/youtube/reporting/v1/reports), [bulk Reach registry](https://developers.google.com/youtube/reporting/v1/reports/channel_reports#reach).

This is not every YouTube Studio field. The public APIs have documented combinations, availability, publication lag, and privacy thresholds. The exporter does not collect viewer identities, specific visitors, revenue, comment bodies, caption files or hidden endpoints. An absent metric/date pair is not inferred from totals or from other reports. A live export on an owner-authorized channel returned usable Analytics reports. Some retention and audience queries returned no rows, and there was no active Reach job on that channel.

## Offline tests

```sh
node --test tools/youtube-api/exporter.test.mjs
```
