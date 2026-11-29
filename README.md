# Studio Export

A local Chrome extension that collects the YouTube Studio views you visit and official Analytics reports into one JSON or CSV file. Useful when you want to analyze your channel without giving an AI access to your Google account.

[Italiano](README.it.md) · [Download source ZIP](https://github.com/G-Cioni/studio-export/archive/refs/heads/main.zip) · [Sample JSON](docs/sample-export.json)

![Studio Export open on a synthetic Analytics report](docs/demo.png)

## Install

1. Download and unzip the repository.
2. Open `chrome://extensions` in Chrome 114 or newer and enable **Developer mode**.
3. Choose **Load unpacked** and select the `extension/` folder containing `manifest.json`.
4. On your YouTube Studio tab, open Studio Export. Click **Registra mentre navighi** and navigate through the views you need. Leave each view time to load. The toolbar badge and a small in-page stop button tell you the recorder is running even with the popup closed. Click **Ferma registrazione** to stop. Alternatively, **Aggiungi questa vista** captures just the current view.
5. For official reports, import the CSV or the downloaded ZIP as-is. Use **Scarica JSON** or **Scarica CSV** to save the collection.

Already installed? Get the latest source and click **Reload** on the extension card in `chrome://extensions`; an unpacked extension does not auto-update.

There is no extension build step, Google login inside the extension, hosted backend or Chrome Web Store listing. The current interface is in Italian.

## What is captured

- **Snapshots:** visible headings, selected labels, text and tables from supported Studio views. They are not complete historical reports. A chart’s labels are not its data series.
- **Analytics files:** Use [Advanced mode → Export current view](https://support.google.com/youtube/answer/9717005) to get tables for your selected dates, metrics and dimensions. A ZIP imports every CSV in the archive as its own table, with a row count and a list of any non-CSV files skipped. A malformed CSV rejects the whole ZIP. YouTube limits the current-view export to 500 rows; additional data needs different reports or an authorized official API. Read the file before sharing it with an AI. An exported number is kept as a string; a blank is not zero.

### Recording and permissions

Recording requires explicit start, covers one Studio tab, and never clicks, paginates, or navigates on your behalf. It records supported views in the foreground, deduplicates visible view and filter context, and can miss pages skipped quickly or changes without readable filter labels. The popup reports saved and skipped checks, including pages it cannot read, not every page you visited. It stops when you leave Studio or close the tab, after 60 minutes or 200 capture attempts, or when the collection reaches its limit. A same-origin reload can continue; returning after a stop does not restart it. The JSON includes a coverage summary of the latest recording.

Chrome grants temporary [`activeTab` access](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) when you invoke the extension; there is no persistent host permission. Account settings are not captured. Comments require separate opt-in before you start. Guided snapshots exclude all form values. The extension does not read cookies or call undocumented YouTube endpoints, and does not send data or telemetry anywhere. Data lives only in the current browser session. Download your collection before closing Chrome.

### JSON or CSV?

Use JSON for original values, provenance, and nested structure. CSV is a single long-format UTF-8 spreadsheet file with columns `entry,section,table,row,column,field,value`: each source, table, field and cell can be filtered independently instead of mixing unrelated metrics in the same table. To reduce spreadsheet formula interpretation, values beginning with `=`, `+`, `-` or `@` (including after leading whitespace), or with tab/newline prefixes, get a leading apostrophe in CSV. JSON does not add it. Review either file for private metrics, drafts or comments before sharing.

This project is independent of YouTube and Google. Examples and tests use synthetic data. No MCP, OAuth or automated channel-wide export is included.

## Local limits

ZIP up to 6 MiB (regular ZIP, no encryption or ZIP64), 128 entries, 5 MiB total uncompressed CSV, 2 MiB and 200,000 cells per CSV, 80 items and 7 MiB of JSON per collection. Files in ZIP folders work; ZIPs inside ZIPs are not opened.

## Verify locally

```sh
npm ci
npx playwright install chromium
npm test
```

The tests load the extension in an isolated Chromium profile and use mocked Studio responses. Capture tests use a Studio-only permission in the test copy to simulate the popup invocation; the published manifest requests no host permissions. No live channel is accessed.
