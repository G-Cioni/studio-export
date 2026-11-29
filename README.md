<div align="center">
  <img src="docs/studio-export-cover.svg" width="880" alt="Studio Export. Raw YouTube data in one private JSON. Official APIs via the CLI, with Chrome as an optional fallback.">
  <p><a href="https://github.com/G-Cioni/studio-export/releases/latest"><strong>Download CLI or Chrome</strong></a> · <a href="docs/setup.md">Google setup guide</a> · <a href="#coverage-and-known-limits">Known limits</a> · <a href="README.it.md">Italiano</a></p>
</div>

## Choose your workflow

| Goal | Tool | Result |
| --- | --- | --- |
| Analyze your channel or its videos with raw numbers | **CLI, recommended** | Official YouTube API responses, a coverage manifest and one JSON bundle for analysis. |
| Save what’s visible in Studio or combine reports downloaded manually | **Chrome extension, optional** | Snapshots, local CSV/ZIP import, and a guided checklist for clicks, retention and traffic on one video. |

Both run locally. The CLI authenticates directly with Google using your OAuth Desktop client. The extension uses the Studio tab you authorize. Neither sends the export to an AI service.

## CLI quick start

1. Complete the [one-time Google Cloud setup](docs/setup.md). No API key or pasted access token is required.
2. With **Node.js 22+**, unzip the CLI download and double-click **`studio-export.command`** on macOS, or run `node cli.mjs` from the extracted folder. Select the channel’s Google account in the browser.
3. Open the new dated folder in `~/YouTube private exports`. Use **`studio-export-per-ai.json`** as the analysis input. Check `manifest.json` to see what was retrieved, empty or unavailable.

The default window is the last 90 days through yesterday (UTC). Override it with `--from YYYY-MM-DD --to YYYY-MM-DD`. See the [CLI reference](tools/youtube-api/README.md) for exact report coverage and options.

## Coverage and known limits

| Data | What works | What to watch for |
| --- | --- | --- |
| Channel and upload inventory | Resolves the authorized channel and paginates its uploads. Reads metadata for videos verified to belong to that channel. | Not a backup of video files, captions, comments, or deleted uploads. If the account has access to several channels, select the intended channel explicitly. |
| Views, watch time, engagement and breakdowns | Queries official [Analytics channel and video reports](https://developers.google.com/youtube/analytics/channel_reports), including supported traffic, device and geography breakdowns. | Availability varies by metric, video and date. There is no single export of every Studio field. The last fully processed day can be earlier than the requested end date. |
| Audience and retention | Requests supported aggregate demographics and video retention by elapsed position. | Google can return no rows. That is **not zero**, and average duration is not a substitute for a retention curve. No individual viewer data. |
| Impressions and CTR | `--reporting` reads existing [Reach CSVs](https://developers.google.com/youtube/reporting/v1/reports/channel_reports#reach), when available. | Enabling the API does not create a report. Studio Export never creates jobs; a new job generates files asynchronously, with only a [limited historical window](https://developers.google.com/youtube/reporting/v1/reports). |
| Local export size | Raw source files and `manifest.json` are written separately. The optional combined JSON preserves source values. | The combined file is capped at **25 MiB**; if skipped, use the raw files. API, request and local storage limits are surfaced rather than hidden. |

**Verified:** the CLI completed an authenticated export on a real owner-authorized channel. Analytics returned usable reports; some retention and audience queries returned no rows, and no Reach job was active on that channel. Automated tests use synthetic fixtures and cover the OAuth callback, raw value preservation, limits and Chrome capture. No real channel data is committed.

## Chrome fallback

1. Unzip the **Chrome** download from [Releases](https://github.com/G-Cioni/studio-export/releases/latest). Open `chrome://extensions`, enable **Developer mode**, and use **Load unpacked** on the `extension/` folder.
2. In YouTube Studio, select **Analyze this video** from a video tab, or **Export channel overview** for the supported channel views. Recording and single-view capture are under **Manual tools**.
3. If a metric is missing, download the relevant CSV/ZIP in [Studio Advanced Mode](https://support.google.com/youtube/answer/9717005) and add it to Studio Export. Studio's individual report export limit is 500 rows.

The extension captures readable views, not hidden chart series or all videos. Video scope is established by a matching video ID, never by title. A table without an ID needs explicit confirmation. Its session collection is temporary; download it before closing Chrome. [Example video report (synthetic)](docs/sample-video-analysis.json) · [Example view export (synthetic)](docs/sample-export.json).

## Privacy and development

No telemetry, account passwords or cookie collection. The CLI requests read-only Google scopes and does not persist access tokens. Downloaded reports can include private metrics or titles: review them before sharing. Never commit the OAuth client JSON, tokens or exported data. See [YouTube API Services Developer Policies](https://developers.google.com/youtube/terms/developer-policies).

```sh
node --test tools/youtube-api/*.test.mjs
npm ci
npx playwright install chromium
PLAYWRIGHT_MODULE=playwright npm test
```

Independent project. Not affiliated with YouTube or Google.
