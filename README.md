<div align="center">
  <img src="docs/studio-export-cover.png" width="880" alt="Studio Export: take your YouTube Studio data with you. Export JSON or CSV without an account connection.">
  <p><strong>Use your channel’s data without giving another tool access to your channel.</strong></p>
  <p><a href="https://github.com/G-Cioni/studio-export/releases/latest"><strong>Get Studio Export</strong></a> · <a href="#quick-start">Quick start</a> · <a href="docs/sample-export.json">Sample JSON</a> · <a href="README.it.md">Italiano</a></p>
</div>

## Get your data out. Decide where it goes next.

Studio Export has two local tools. **Use the CLI first** to collect raw numbers from YouTube’s official APIs into one JSON for your AI. Keep the Chrome extension for a visible Studio page or a report you downloaded manually. Neither uploads your data.

## CLI: the shortest path for raw data

1. Use your own Google OAuth Desktop client. Follow the [one-time setup guide](tools/youtube-api/README.md#run), then keep the client JSON outside the repository in your local configuration.
2. From the CLI ZIP, double-click **studio-export.command** on macOS (Node.js 22+), or run `node cli.mjs`. Select your YouTube account in Google.
3. Give your AI **studio-export-per-ai.json** from the new dated folder in `~/YouTube private exports`. This covers the last 90 days by default. If the bundle is too large, the folder still holds the raw data and coverage manifest.

The CLI does not claim data Google did not return. **Impressions and CTR** need available Reach reports via `--reporting`; it never starts a reporting job on its own. Retention and audience breakdowns can be empty. Credentials, tokens and exports do not belong in this repository.

## Chrome: optional fallback

| If you want to… | Use |
| --- | --- |
| Save one report or video page | **Add this view** captures the readable content currently shown. |
| Gather several views on a single visit | **Record while you browse** captures the readable views you open in that Studio tab. A REC indicator stays visible after the popup closes. |
| Keep every table in an official Analytics download | **Import full report · ZIP or CSV**. The ZIP stays one report, with a list of its tables and row counts. |
| Prepare an AI brief about one video | **Analyze this video** selects the current Studio video and creates one JSON for clicks, retention and traffic. |
| Gather analytics without going page by page | **Collect visible analytics** opens the supported views in a disposable background tab. On a channel page, use **Collect channel analytics**. |

## Quick start

1. Download the **Chrome ZIP** from the [latest release](https://github.com/G-Cioni/studio-export/releases/latest) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and pick the `extension/` folder.
3. Open [YouTube Studio](https://studio.youtube.com/) and launch **Studio Export** from Chrome’s Extensions menu.
4. Capture a view, start a recording, or import a report. Then select **Download JSON** or **Download CSV**.

Chrome 114 or newer. English by default; select **Italiano** in the popup to switch. There’s no build step or extra sign-in. This is not a Chrome Web Store listing.

## Analyze one video

Open a video in Studio and choose **Analyze this video**. The current video is selected automatically. Collect its Overview, Reach, Engagement and Audience views without leaving your tab. The combined brief checks clicks, audience retention and traffic together; it shows what each question still needs. Studio snapshots provide context, not the underlying chart data. Use the guided steps to import the official CSV or ZIP if Studio offers it.

Records carrying a matching video ID can be associated directly. For a file with no video ID, confirm the specific table only if you know it belongs to that video. The export distinguishes that confirmation from an ID match. It never joins data by title alone. Missing dates and incompatible evidence stay visible; a partial brief is marked as partial rather than filled in.

See a [synthetic analysis package](docs/sample-video-analysis.json). The result is one JSON with all three questions, shared evidence, sources and instructions for an AI. Studio Export does not send it to an AI or draw conclusions for you.

<details>
  <summary>See the checklist with synthetic data</summary>
  <img src="docs/video-analysis.png" width="780" alt="Studio Export checks which fields and sources are available for a fictional video.">
</details>

## What the export can and can’t see

- **Views:** Studio has to render the data before the extension can capture it. A chart label is not a data series. In recording mode, stay on a view long enough for it to load; the export reports skipped or truncated observations. Recording stops if you leave Studio or close the tab. For a bounded automatic pass, collect a video’s four supported analytics views or a channel’s Overview, Content and Audience. Neither is a full account export.
- **Official reports:** In [Analytics → Advanced mode → Export current view](https://support.google.com/youtube/answer/9717005), select the dates, filters and breakdown you need. YouTube limits that individual export to 500 rows. Studio Export can combine multiple reports; it does not invent rows beyond what YouTube exported.
- **Formats:** JSON keeps each source, table and value distinct. CSV uses one line per field or cell so mixed reports can share one file. Values that a spreadsheet might interpret as formulas are escaped in CSV. The input value is preserved in JSON.

[See a small synthetic JSON export](docs/sample-export.json).

## Privacy and local limits

Manual capture uses Chrome’s temporary access to the selected tab. Automatic collection may ask for optional access to YouTube Studio; it uses this only when you start a collection. It never navigates your original tab or changes anything in Studio. Comments are off by default. It does not read cookies or call undocumented endpoints, and has no telemetry or upload feature. Review your file before sharing it: a Studio export may contain private metrics or nonpublic titles.

A recording is limited to one tab, 60 minutes or 200 observations. Collections hold up to 80 entries and 7 MiB of JSON, subject to Chrome’s session quota. The collection is cleared when Chrome closes. For ZIP imports, see the [format limits](README.it.md#limiti-dei-file). This is an independent project, not affiliated with YouTube or Google.

## Develop and verify

```sh
npm ci
npx playwright install chromium
PLAYWRIGHT_MODULE=playwright npm test
```

The suite uses synthetic data in an isolated Chromium profile. It covers capture, recording across navigation, comment opt-in, import of official report-shaped archives and downloads. There is no real channel data in this repository. When opening an issue, use a synthetic example instead of uploading your export.
