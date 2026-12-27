# Cuba situation room

A static web page that tracks signs of a United States attack on Cuba, from public data.

- **Level.** One level (Quiet, Elevated, Signs of imminent action, Attack reported under way), worked out in the browser by fixed rules. No person and no AI sets it. The rules are in `assets/watch.js` and in plain words on `method.html`.
- **On X.** Posts shown as headline cards: three large news outlets, then the analysts the site follows. Officials, reporters and what is going viral are at the foot of the page. Other languages are translated.
- **Prediction markets.** The main strike market is charted near the top. Two more charts, odds by deadline and the largest bets are under "More markets" lower down.
- **Map.** Aircraft and reported US Navy ship positions, as the page's background, with one list of ships and aircraft beside it. On a phone it is a box inside its own section instead.
- **Timeline.** Relevant events from the past two days, one line per event, with how many outlets carry it.
- **Warning signs.** One grid of tiles. Six decide the level: ships and aircraft, airspace, officials, diplomacy and travel advice, conditions inside Cuba, and markets. Each reads As usual, Unusual or Alarm, or Too new to judge, with the evidence behind a tap. A seventh tile shows the Havana flights.
- **US airliners in Havana.** The regular Miami to Havana flights: how many are in Cuba, which flew, and the past week.
- **Sources and method.** `method.html` explains the rules, what counts as confirmed, what the page cannot see, and which sources answered.

Nothing on the page is checked by a person.

## How it works

- `index.html`, `assets/`, `vendor/` are the page. It shows the collector's last aircraft snapshot, and live positions once the relay's feed is running.
- `scripts/collect.mjs` reads every source in `scripts/sources.mjs` and writes `data/*.json`. It needs Node 20 or newer and has no dependencies.
- `.github/workflows/collect.yml` runs the collector and publishes the result to GitHub Pages. GitHub's own 5-minute schedule arrives hours late, so the relay's timer starts this workflow every 5 minutes.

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

## Languages

The page is in English, with Spanish behind the switch in the masthead or `?lang=es` in the address. English stays in the code and the HTML. The Spanish is in `assets/es.js`, which is fetched only when Spanish is on, and `assets/i18n.js` says at its top how to add a string. What a source wrote (headlines, posts, market questions, FAA notices) is never translated by the page: in Spanish, a Spanish original is shown as written and English text is marked "en inglés".

## Change the sources

Edit `scripts/sources.mjs` for feeds and keywords, `assets/directory.js` for the X accounts and outside links, and `X_HANDLES` in `relay/worker.js` for the accounts Grok searches.

## Credits

Aircraft data: adsb.fi, with adsb.lol (Open Database License) as backup. Coastlines: Natural Earth. Map library: Leaflet.
Signals: IODA at Georgia Tech, Polymarket, the Federal Aviation Administration, USNI News, and the travel advice services of the United States, United Kingdom, Canada and Germany.
