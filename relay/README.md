# Optional aircraft relay

Without this, the page shows live positions from OpenSky Network, which gives each visitor's network a small daily allowance and carries no aircraft types. With this relay the page gets full live data (types, registrations, military flags) every 20 seconds.

1. Create a free account at https://dash.cloudflare.com.
2. Workers and Pages, Create, Worker. Name it, for example `cuba-planes`. Deploy the starter.
3. Edit code: replace everything with the contents of `worker.js` from this folder. Deploy.
4. Copy the worker's address, for example `https://cuba-planes.your-name.workers.dev`.
5. In `assets/config.js`, set `PLANE_RELAY` to that address and commit.

Open `<worker address>/cuba` in a browser to check it: you should see a list starting with `{"now":`.
