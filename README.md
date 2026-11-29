# Studio Export

A local Chrome extension that turns selected YouTube Studio views and official Analytics reports into one structured JSON file. Useful when you want to analyze your channel without giving an AI access to your Google account.

[Italiano](README.it.md) · [Download source ZIP](https://github.com/G-Cioni/studio-export/archive/refs/heads/main.zip) · [Sample JSON](docs/sample-export.json)

![Studio Export open on a synthetic Analytics report](docs/demo.png)

## Install

1. Download and unzip the repository.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Choose **Load unpacked** and select the `extension/` folder containing `manifest.json`.
4. On a YouTube Studio tab, open Studio Export. Click **Aggiungi questa vista** to capture the current view, or import official Analytics files. If Studio downloads a ZIP, select the ZIP itself; no manual extraction. Use **Scarica JSON** to download your collection.

There is no extension build step, Google login inside the extension, hosted backend or Chrome Web Store listing. The current interface is in Italian.

## What is captured

- **Snapshots:** visible headings, selected labels, text and tables from supported Studio views. They are not complete historical reports. A chart’s labels are not its data series.
- **Analytics files:** Use [Advanced mode → Export current view](https://support.google.com/youtube/answer/9717005) to get tables for your selected dates, metrics and dimensions. A ZIP imports every CSV in the archive as its own table, with a row count and a list of any non-CSV files skipped. A malformed CSV rejects the whole ZIP. YouTube limits the current-view export to 500 rows; additional data needs different reports or an authorized official API. Read the file before sharing it with an AI. An exported number is kept as a string; a blank is not zero.

Snapshots run only after you press the button on a Studio tab. Comments require a separate opt-in. The extension does not read cookies or call undocumented YouTube endpoints, and does not send data or telemetry anywhere. Collections stay in the current browser session; download the JSON before closing Chrome. The JSON schema includes coverage and provenance so an analysis can distinguish interface text from official report data.

This project is independent of YouTube and Google. Examples and tests use synthetic data. No MCP, OAuth or automated channel-wide export is included.

## Local limits

ZIP up to 6 MiB (regular ZIP, no encryption or ZIP64), 128 entries, 5 MiB total uncompressed CSV, 2 MiB and 200,000 cells per CSV, 80 items and 7 MiB of JSON per collection. Files in ZIP folders work; ZIPs inside ZIPs are not opened.

## Verify locally

```sh
npm ci
npx playwright install chromium
npm test
```

The tests load the extension in an isolated Chromium profile and use mocked Studio responses. They do not sign in to a channel or fetch account data.
