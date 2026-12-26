# Cuba situation room

A static web page that watches Cuba through public data:

- **Aircraft.** Live positions over and around the island from ADS-B (Automatic Dependent Surveillance-Broadcast, the signal aircraft transmit about themselves), with military and Cuban-registered aircraft marked.
- **News wire.** Cuban independent press, Cuban state media, world press and official statements, side by side.
- **Flash.** Recent items that match alert keywords such as strike, warship, evacuation or nationwide blackout.
- **Unverified chatter.** Telegram, Bluesky, Mastodon, Reddit and, with a Grok key, X.
- **Signals.** Internet connectivity, share of world news attention, prediction markets, earthquakes, weather.
- **Source health.** Which sources answered at the last run.

Nothing on the page is checked by a person. A keyword match or a rumor is a prompt to read further.

## How it works

- `index.html`, `assets/`, `vendor/` are the page. It shows the collector's last aircraft snapshot. Free aircraft networks do not let web pages call them directly, so truly live positions (every 20 seconds) need the small relay in `relay/`.
- `scripts/collect.mjs` reads every source in `scripts/sources.mjs` and writes `data/*.json`. It needs Node 20 or newer and has no dependencies.
- `.github/workflows/collect.yml` runs the collector every 5 minutes (GitHub often runs schedules late) and publishes the result to GitHub Pages.

## Set up on GitHub

1. Make the repository public (GitHub Pages on a free account needs that).
2. Settings, Pages, Build and deployment, Source: choose **GitHub Actions**.
3. Actions tab: open "Collect and deploy" and press "Run workflow". The site address appears in the run summary.

## Optional: live X posts through Grok

X has no free feed. With an xAI API key the collector asks Grok to search X once an hour for posts from the key accounts and for unconfirmed reports.

1. Create a key at https://console.x.ai (API keys).
2. In the repository: Settings, Secrets and variables, Actions, New repository secret. Name `XAI_API_KEY`, value the key.
3. Optional repository variables on the same page: `XAI_EVERY_MIN` (minutes between Grok runs, default 60), `XAI_MODEL`, `XAI_BASE_URL`.

Each Grok run is two paid requests. Watch the spend in the xAI console and raise `XAI_EVERY_MIN` if it is too high.

## Run it locally

```bash
npm run collect
```

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080.

## Change the sources

Edit `scripts/sources.mjs` for feeds and keywords, and `assets/directory.js` for the X accounts and outside links.

## Credits

Aircraft data: adsb.fi, with adsb.lol (Open Database License) as backup. Coastlines: Natural Earth. Map library: Leaflet.
Signals: IODA at Georgia Tech, GDELT, Polymarket, US Geological Survey, Open-Meteo, US National Hurricane Center.
