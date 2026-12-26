# Cuba situation room

A static web page that watches Cuba through public data:

- **Situation brief.** A short AI-written summary and the three most recent events that two or more separate outlets, or an official source, reported.
- **Aircraft.** Live positions over and around the island from ADS-B (Automatic Dependent Surveillance-Broadcast, the signal aircraft transmit about themselves), with military and Cuban-registered aircraft marked.
- **News wire.** Cuban independent press, Cuban state media, world press and official statements, side by side.
- **Flash.** Recent items that match alert keywords such as strike, warship, evacuation or nationwide blackout.
- **Unverified chatter.** Telegram, Bluesky, Mastodon and, through the relay with a Grok key, X.
- **Signals.** Internet connectivity, share of world news attention, prediction markets, earthquakes, weather.
- **Source health.** Which sources answered at the last run.

Nothing on the page is checked by a person. A keyword match or a rumor is a prompt to read further.

## How it works

- `index.html`, `assets/`, `vendor/` are the page. It shows the collector's last aircraft snapshot, and live positions once the relay's feed is running.
- `scripts/collect.mjs` reads every source in `scripts/sources.mjs` and writes `data/*.json`. It needs Node 20 or newer and has no dependencies.
- `.github/workflows/collect.yml` runs the collector every 5 minutes (GitHub often runs schedules late) and publishes the result to GitHub Pages.

## Set up on GitHub

1. Make the repository public (GitHub Pages on a free account needs that).
2. Settings, Pages, Build and deployment, Source: choose **GitHub Actions**.
3. Actions tab: open "Collect and deploy" and press "Run workflow". The site address appears in the run summary.

## Live aircraft and X posts: the relay

`relay/worker.js` is a small Cloudflare Worker (free plan). While someone has the page open, `.github/workflows/live.yml` pushes aircraft positions to it every 20 seconds and the page reads them from there. With a Grok key connected it also serves posts from X: credits are only spent when someone has the page open, each answer is kept for two hours, and there are at most 6 refreshes a day (about 10 US cents each). See `relay/README.md`. The page finds the relay through `PLANE_RELAY` in `assets/config.js`.

## Run it locally

```bash
npm run collect
```

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080.

## Change the sources

Edit `scripts/sources.mjs` for feeds and keywords, `assets/directory.js` for the X accounts and outside links, and `X_HANDLES` in `relay/worker.js` for the accounts Grok searches.

## Credits

Aircraft data: adsb.fi, with adsb.lol (Open Database License) as backup. Coastlines: Natural Earth. Map library: Leaflet.
Signals: IODA at Georgia Tech, GDELT, Polymarket, US Geological Survey, Open-Meteo, US National Hurricane Center.
