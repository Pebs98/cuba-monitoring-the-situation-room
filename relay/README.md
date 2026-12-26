# Relay

A small Cloudflare Worker (the free plan is enough) that gives the page two things it cannot get by itself:

- **Live aircraft.** Aircraft networks do not let web pages call them, and they refuse requests from Cloudflare. So while someone has the page open, the GitHub workflow in `.github/workflows/live.yml` reads aircraft every 20 seconds and pushes them to the relay, and the page reads them from there. When nobody is watching, nothing runs. After opening the page it takes 5 to 15 minutes for the feed to start, because GitHub starts scheduled jobs late.
- **Posts from X**, found by Grok (the xAI API). Credits are only spent when someone has the page open. Each answer is kept for two hours, and there are at most 6 refreshes a day (about 10 US cents each).

- **The situation brief**, a short AI summary plus up to three recent events that three or more separate outlets (or an official source) reported. Grok writes it from the headlines the collector already gathered, with no search, so a refresh costs a little under one US cent. It is written only when someone has the page open and kept for 30 minutes.

- **The timer.** GitHub runs 5-minute schedules hours late, so Cloudflare wakes the relay every minute. Every 5 minutes it starts the collector on GitHub, and when someone is watching and no aircraft have arrived for 90 seconds it starts the live feed. This needs a third secret, `GH_TOKEN`: a fine-grained GitHub token limited to this repository, with Actions set to read and write. `GET /health` shows when the timer last ran and what GitHub answered (204 means started).

## Set up

From a terminal in this folder, with a free Cloudflare account:

```bash
npx wrangler login
```

```bash
npx wrangler deploy
```

Three secrets, each stored encrypted at Cloudflare. Neither goes in this repository or in the page:

```bash
npx wrangler secret put INGEST_TOKEN
```

```bash
npx wrangler secret put XAI_API_KEY
```

```bash
npx wrangler secret put GH_TOKEN
```

`INGEST_TOKEN` is any long random text. Save the same value as a repository secret named `INGEST_TOKEN` on GitHub (Settings, Secrets and variables, Actions), so the workflow may push aircraft. `XAI_API_KEY` is the Grok key from https://console.x.ai.

Then set `PLANE_RELAY` in `assets/config.js` to the worker's address.

## Settings

Plain variables in `wrangler.toml` under `[vars]`: `X_TTL_MIN` (minutes an X answer is kept, set to 120), `X_DAILY_MAX` (refreshes a day, set to 6, 0 switches X posts off), `X_TOTAL_MAX` (refreshes ever, set to 60: raise it when you add credit), `ALLOWED_ORIGIN` (the site's address: only it counts as someone watching or may start a paid refresh), `NEWS_URL` (where the collected headlines are), `BRIEF_TTL_MIN`, `BRIEF_DAILY_MAX`, `BRIEF_TOTAL_MAX` (the same three limits for the brief), and optionally `XAI_MODEL`, `XAI_BASE_URL`.
