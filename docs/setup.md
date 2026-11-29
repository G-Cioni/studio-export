# Set up Studio Export CLI with Google Cloud

Use this guide once per Google Cloud project. No browser extension is required for the CLI.

## 1. Choose a project and enable the APIs

Sign in to the [Google Cloud Console](https://console.cloud.google.com/) with the Google account that can manage your YouTube channel. Select a personal project you control or create a project such as **Studio Export**. An existing project with a YouTube API key can be reused; leave the key alone. The API key cannot authorize access to private Analytics.

Enable these APIs **in the same project**:

- [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com) for the channel and its uploaded videos.
- [YouTube Analytics API](https://console.cloud.google.com/apis/library/youtubeanalytics.googleapis.com) for structured Analytics queries.
- [YouTube Reporting API](https://console.cloud.google.com/apis/library/youtubereporting.googleapis.com), only if you plan to read existing native bulk reports with `--reporting`.

If the library page says **Manage**, that API is already enabled. Check the project selector before enabling anything.

## 2. Set up the OAuth consent screen

Open [Google Auth Platform](https://console.cloud.google.com/auth/overview). If it is not set up yet, choose **Get started**. Use a readable application name and your own support and contact email. For an app using a personal Google account, select **External**, keep publishing status at **Testing**, and under **Audience → Test users** add the exact Google account that will authorize access.

For your own use as a listed test user, you do not need to publish the app just to clear a Testing restriction. Do not make the app public to troubleshoot consent.

## 3. Create the Desktop client

In [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients), choose **Create client → Desktop app**, name it **Studio Export CLI**, then download the client JSON. Do not use the **Web application** type. The CLI uses the local callback described in [Google’s Desktop OAuth guide](https://developers.google.com/identity/protocols/oauth2/native-app).

The JSON is the app's local OAuth configuration, not an access token. Treat it as sensitive anyway. On macOS, put it outside the source repository:

```sh
umask 077
config="$HOME/Library/Application Support/Studio Export"
mkdir -p "$config"
if [ ! -e "$config/oauth-client.json" ] && [ ! -L "$config/oauth-client.json" ]; then
  install -m 600 "$HOME/Downloads/REPLACE_WITH_YOUR_DOWNLOADED_FILENAME.json" "$config/oauth-client.json"
else
  echo "A local OAuth configuration already exists; not overwritten."
fi
```

Do not overwrite an unrelated configuration. If you need a backup, make a separate owner-only copy on your device or in a secure store you control. Do not paste the file into chat, an issue, a repository, or an AI prompt. You can also leave it in a private folder and pass its path explicitly with `--client`.

## 4. Run your first export

Download the **CLI** ZIP from [Releases](https://github.com/G-Cioni/studio-export/releases/latest), extract it, and install **Node.js 22+** if needed. On macOS, double-click `studio-export.command`, or open Terminal in the extracted folder and run:

```sh
node cli.mjs
```

Google will open in your browser. Choose the Google account that owns or can administer the intended YouTube channel, then approve the YouTube and Analytics read-only access shown. The CLI does not ask for your password or copy an authorization code into chat. It selects the account's single channel if unambiguous. If more than one is returned, find its `UC…` channel ID in Studio and rerun with `--channel`.

The terminal prints a dated private output folder under `~/YouTube private exports`. Use `studio-export-per-ai.json` for analysis and read its coverage section first. Keep `manifest.json` and the raw files for verification. If the combined file is skipped due to size, the other files are still available.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| **Access blocked** / OAuth error `403: access_denied` before consent | Check **Audience → Test users** in the exact project that owns the Desktop client. Add the Google account selected in the browser. Start a fresh CLI run. No need to publish the testing app. |
| Authorized, but Analytics or Reporting returns `403` | Check that the specific API is enabled in the client’s project and that you approved the requested scopes. A generic 403 may have other causes; do not assume all 403s mean the same thing. |
| Zero accessible channels or channel/owner mismatch | Pick the Google account and channel that actually owns the data. A YouTube Studio invitation alone may not confer API access. |
| Reporting is available but has no jobs/files | API enablement is not report activation. Reach needs an existing Reporting job and generated files. Studio Export v0.7.0 does not create jobs. For manually available historical data, export the relevant report from Studio. |
| No rows for retention or demographics | The API returned no rows, not zero. Check the period, video and coverage in Studio. Small audiences or data processing can limit what is exposed. |
| Local browser sign-in timed out | Close the old consent tab and rerun. The callback listener is temporary. |

For privacy review, separate API requirements and exact flags, see the [CLI reference](../tools/youtube-api/README.md) and [Google's YouTube authorization guide](https://developers.google.com/youtube/reporting/guides/authorization).
