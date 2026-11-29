# YouTube official API export (local prototype)

A separate read-only CLI, not a Chrome extension feature. It produces structured responses, not screenshots or rendered text. No OAuth credential or real channel was used in its tests. Do not point it at someone else’s channel.

## Run

Requires Node.js 22+ and an OAuth access token for the Google account authorized to manage the **specific YouTube channel** (select that channel during authorization if applicable). Enable YouTube Data API v3 and YouTube Analytics API in your Cloud project; enable YouTube Reporting API only if using the bulk option. Request only:

- `https://www.googleapis.com/auth/youtube.readonly`
- `https://www.googleapis.com/auth/yt-analytics.readonly`

This prototype consumes an access token via the environment. It never obtains, refreshes, prints or writes credentials. Do not use an API key, cookie, client secret or refresh token here. Do not put a literal token in command history, use a tracing shell, or run with the token in a shared process environment.

```sh
node tools/youtube-api/cli.mjs --catalog
# Set YOUTUBE_ACCESS_TOKEN securely in the local environment before running.
node tools/youtube-api/cli.mjs --channel UC_REPLACE_WITH_REAL_CHANNEL_ID \
  --from 2026-01-01 --to 2026-06-30 --out "$HOME/YouTube private exports"
unset YOUTUBE_ACCESS_TOKEN
```

Add `--reporting` to read **existing** supported bulk jobs. If a Reach job is absent, configure it with an appropriate owner-authorized Google Reporting workflow separately; this runner never creates one. Newly configured jobs do not imply full historical backfill. A request budget of 2,000 includes pagination and retry attempts. Set a higher or lower explicit budget with `--max-requests N` (1–20,000). Exit 2 means there is a partial export to inspect; exit 1 means no export was published. Ownership is required even for public channels.

## Files and provenance

- `data/`: channel resource selected from authenticated `channels.list(mine=true)`; paged uploads playlist; per-video metadata in batches of 50 and only after ownership verification. The manifest records IDs that were present in uploads but lack verified owned metadata. Deleted, hidden or inaccessible metadata or Analytics are not silently replaced.
- `analytics/`: untouched successful Analytics response JSON, including API columns, types and rows. Query IDs, date parameters, page filenames, raw row counts, errors, and observed day ranges when the response contains a `day` column are in `manifest.json`. Channel and video scopes are separate. Daily queries are split at 365 days; non-daily percentages and aggregates are not split or averaged.
- `reporting/`: unmodified, UTF-8 CSV files from supported jobs already available to this OAuth channel. Every data row must contain the selected channel ID. Metadata includes file ID, job type, timestamps and the column names. Report download URLs are never written. The date filter includes resources whose start timestamp falls in the corresponding requested UTC interval; it does not pretend to crop an entire server-produced file. Retained revisions may overlap; do not sum them.
- `manifest.json`: actual versus expected requests, per-query status, ownership gaps, omitted/unconfigured bulk types and source refs. An empty response is not zero. Local response caps (16 MiB JSON, 32 MiB CSV), storage budget (1 GiB of data) and request budget surface explicitly rather than skipping silently.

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

This is not every YouTube Studio field. The public APIs have documented combinations, availability, publication lag, and privacy thresholds. The exporter does not collect viewer identities, specific visitors, revenue, comment bodies, caption files or hidden endpoints. An absent metric/date pair is not inferred from totals or from other reports. No live integration has been validated.

## Offline tests

```sh
node --test tools/youtube-api/exporter.test.mjs
```
