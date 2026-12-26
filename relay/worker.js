// Optional aircraft relay for Cloudflare Workers (free plan is enough).
// adsb.fi does not let web pages call it directly, so this small worker fetches the
// three circles that cover Cuba plus the military list, merges them, and serves the result
// with the header browsers need. Results are cached for 15 seconds, so many viewers
// still cause only a handful of upstream requests a minute.
//
// Not tested by the author of this repository on a live Cloudflare account: check it after deploying.

const POINTS = [[22.6, -82.6], [21.5, -78.6], [20.3, -74.9]];
const WATCH = { s: 18.5, n: 25.2, w: -86.5, e: -73 };
const REGION = { s: 15, n: 30, w: -92, e: -68 };
const BASE = 'https://opendata.adsb.fi/api/v2';
const inBox = (a, b) => a.lat >= b.s && a.lat <= b.n && a.lon >= b.w && a.lon <= b.e;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HEADERS = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=15' };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== '/cuba') return new Response('Use /cuba', { status: 404 });
    const cache = caches.default;
    const key = new Request(`${url.origin}/cuba`);
    const hit = await cache.match(key);
    if (hit) return hit;

    const seen = new Map();
    try {
      for (const [lat, lon] of POINTS) {
        const j = await (await fetch(`${BASE}/lat/${lat}/lon/${lon}/dist/250`)).json();
        for (const a of j.ac || j.aircraft || []) if (a.lat != null && inBox(a, WATCH)) seen.set(a.hex, a);
        await sleep(1100); // adsb.fi asks for at most one request a second
      }
      const mil = await (await fetch(`${BASE}/mil`)).json();
      for (const a of mil.ac || mil.aircraft || []) if (a.lat != null && inBox(a, REGION)) seen.set(a.hex, { ...a, dbFlags: (a.dbFlags || 0) | 1 });
    } catch (e) {
      return new Response(JSON.stringify({ error: String(e) }), { status: 502, headers: HEADERS });
    }
    const res = new Response(JSON.stringify({ now: Date.now(), ac: [...seen.values()] }), { headers: HEADERS });
    ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  },
};
