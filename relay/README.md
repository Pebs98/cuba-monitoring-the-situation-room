# Optional aircraft relay

Without this, the page shows an aircraft snapshot that the collector refreshes every 5 to 20 minutes. With this relay the page gets live positions every 20 seconds.

In the Cloudflare dashboard:

1. Create a free account at https://dash.cloudflare.com.
2. Workers and Pages, Create, Worker. Name it, for example `cuba-planes`. Deploy the starter.
3. Edit code: replace everything with the contents of `worker.js` from this folder. Deploy.
4. Copy the worker's address, for example `https://cuba-planes.your-name.workers.dev`.
5. In `assets/config.js`, set `PLANE_RELAY` to that address and commit.

Or from a terminal in this folder, after creating the account:

```bash
npx wrangler login
```

```bash
npx wrangler deploy
```

Open `<worker address>/cuba` in a browser to check it: you should see a list starting with `{"now":`.
