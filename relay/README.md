# Relay

A small Cloudflare Worker (the free plan is enough) that gives the page two things it cannot get by itself:

- `/cuba`: live aircraft every 20 seconds. Without the relay the page shows a snapshot that is 5 to 20 minutes old.
- `/x`: posts from X, found by Grok (the xAI API). Needs a Grok key. Credits are only spent when someone has the page open. Each answer is kept for an hour, and there are at most 12 refreshes a day.

## Set up

From a terminal in this folder, with a free Cloudflare account:

```bash
npx wrangler login
```

```bash
npx wrangler kv namespace create X_CACHE
```

Put the id that command prints into `wrangler.toml`, then:

```bash
npx wrangler deploy
```

```bash
npx wrangler secret put XAI_API_KEY
```

The last command asks for the Grok key (from https://console.x.ai) and stores it encrypted at Cloudflare. It never goes in this repository or in the page.

Then set `PLANE_RELAY` in `assets/config.js` to the worker's address.

## Settings

Optional plain variables in `wrangler.toml` under `[vars]`: `X_TTL_MIN` (minutes an answer is kept, default 60), `X_DAILY_MAX` (refreshes a day, default 12), `XAI_MODEL`, `XAI_BASE_URL`.
