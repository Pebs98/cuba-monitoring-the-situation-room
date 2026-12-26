// Relay for Cloudflare Workers (the free plan is enough). Two jobs:
//
//   GET /cuba  Live aircraft. adsb.fi does not let web pages call it directly, so this fetches the
//              three circles that cover Cuba plus the military list, merges them, and serves the
//              result with the header browsers need. Kept for 15 seconds.
//
//   GET /x     Posts from X, found by Grok (xAI API). Only runs when a page asks, so no credits are
//              spent while nobody is looking. The answer is kept for X_TTL_MIN minutes and refreshed
//              at most X_DAILY_MAX times a day. Needs the XAI_API_KEY secret and the X_CACHE store.

const POINTS = [[22.6, -82.6], [21.5, -78.6], [20.3, -74.9]];
const WATCH = { s: 18.5, n: 25.2, w: -86.5, e: -73 };
const REGION = { s: 15, n: 30, w: -92, e: -68 };
const BASE = 'https://opendata.adsb.fi/api/v2';
const KEEP_MS = 15000;
const X_HANDLES = ['DiazCanelB', 'BrunoRguezP', 'CubaMINREX', 'CarlosFdeCossio', 'SecRubio', 'WHAAsstSecty', 'USEmbCuba', 'Southcom', '14ymedio', 'MarioJPenton'];
const X_MODELS = ['grok-4-1-fast', 'grok-4-fast', 'grok-4'];

const inBox = (a, b) => a.lat >= b.s && a.lat <= b.n && a.lon >= b.w && a.lon <= b.e;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const headers = (maxAge) => ({ 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': `public, max-age=${maxAge}` });
const json = (body, maxAge = 15, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: headers(maxAge) });

// ---------- aircraft ----------

let memo = { at: 0, body: '' }; // kept in memory between requests, as a second line behind Cloudflare's cache
let pending = null;

// The aircraft networks turn away requests that do not say who is asking.
async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'cuba-situation-room-relay/1.0', Accept: 'application/json' } });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${new URL(url).hostname} answered ${res.status} with ${text.slice(0, 60).replace(/\s+/g, ' ')}`);
  }
}

async function collect() {
  const seen = new Map();
  for (const [lat, lon] of POINTS) {
    const j = await getJson(`${BASE}/lat/${lat}/lon/${lon}/dist/250`);
    for (const a of j.ac || j.aircraft || []) if (a.lat != null && inBox(a, WATCH)) seen.set(a.hex, a);
    await sleep(1100); // adsb.fi asks for at most one request a second
  }
  const mil = await getJson(`${BASE}/mil`);
  for (const a of mil.ac || mil.aircraft || []) if (a.lat != null && inBox(a, REGION)) seen.set(a.hex, { ...a, dbFlags: (a.dbFlags || 0) | 1 });
  return JSON.stringify({ now: Date.now(), ac: [...seen.values()] });
}

async function aircraft(url, ctx) {
  const cache = caches.default;
  const key = new Request(`${url.origin}/cuba`);
  const hit = await cache.match(key);
  if (hit) return hit;
  if (Date.now() - memo.at < KEEP_MS) return json(memo.body);
  try {
    pending ||= collect().finally(() => { pending = null; });
    memo = { at: Date.now(), body: await pending };
  } catch (e) {
    if (memo.body) return json(memo.body); // serve the last good answer
    return json({ error: String(e.message || e) }, 0, 502);
  }
  const res = json(memo.body);
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

// ---------- X posts through Grok ----------

let pendingX = null;

async function askGrok(env, lastModel) {
  const base = env.XAI_BASE_URL || 'https://api.x.ai/v1';
  const from_date = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const item = '{"handle": "account handle without @", "text": "the post text, verbatim, in its original language, at most 280 characters", "url": "https://x.com/<handle>/status/<id>", "posted_at": "ISO 8601 UTC time"}';
  const prompt =
    'Use X search for two lists about Cuba.\n' +
    `1. "accounts": posts from the last 24 hours by these accounts that concern Cuba or United States policy toward Cuba: ${X_HANDLES.map((x) => '@' + x).join(', ')}. At most 15, newest first.\n` +
    '2. "chatter": posts from the last 6 hours reporting unconfirmed developments in or around Cuba: military movements, ships or aircraft near the island, strikes, ' +
    'blackouts, protests, internet cuts, arrests, evacuations, airspace or flight changes. Prefer accounts that report from Cuba or track ships and aircraft. ' +
    'Skip opinion, jokes and reposts of mainstream headlines. At most 15, newest first.\n' +
    `Return ONLY a JSON object {"accounts": [...], "chatter": [...]}, with no prose and no code fence. Each item: ${item}. ` +
    'Never invent, merge or paraphrase a post. An empty list is fine.';
  let err = 'no model tried';
  for (const model of env.XAI_MODEL ? [env.XAI_MODEL] : [...new Set([lastModel, ...X_MODELS].filter(Boolean))]) {
    const res = await fetch(`${base}/responses`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.XAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: [{ role: 'user', content: prompt }], tools: [{ type: 'x_search', from_date }] }),
    });
    if (!res.ok) {
      err = `xAI answered ${res.status} for model ${model}`;
      if ([400, 404, 422].includes(res.status)) continue; // likely an unknown model name: try the next
      throw new Error(err);
    }
    const j = await res.json();
    const text = j.output_text || (j.output || []).flatMap((o) => o.content || []).map((c) => c.text || '').join('');
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('Grok did not return a list');
    const parsed = JSON.parse(m[0]);
    const clean = (list) =>
      (Array.isArray(list) ? list : [])
        .filter((p) => p && p.text && p.handle)
        .slice(0, 20)
        .map((p) => {
          const handle = String(p.handle).replace(/^@/, '').slice(0, 30);
          return {
            handle,
            text: String(p.text).replace(/\s+/g, ' ').trim().slice(0, 320),
            url: /^https:\/\/(x|twitter)\.com\/[^/]+\/status\/\d+/.test(p.url || '') ? p.url : `https://x.com/${handle}`,
            ts: new Date(Date.parse(p.posted_at) || Date.now()).toISOString(),
          };
        });
    return { accounts: clean(parsed.accounts), chatter: clean(parsed.chatter), model, usage: j.usage || null };
  }
  throw new Error(err);
}

async function xPosts(env) {
  const ttl = (Number(env.X_TTL_MIN) || 60) * 60000;
  const dailyMax = Number(env.X_DAILY_MAX) || 12;
  const empty = { at: 0, accounts: [], chatter: [] };
  if (!env.X_CACHE) return { ...empty, off: 'The relay has no store for X posts yet' };
  const cached = (await env.X_CACHE.get('x', 'json')) || empty;
  const now = Date.now();
  if (now - cached.at < ttl) return cached;
  if (!env.XAI_API_KEY) return { ...cached, off: 'No Grok key is connected to the relay' };
  const day = new Date(now).toISOString().slice(0, 10);
  const count = cached.day === day ? cached.count || 0 : 0;
  if (count >= dailyMax) return { ...cached, capped: true };

  pendingX ||= (async () => {
    // Mark the refresh as taken before calling Grok, so parallel visitors do not each pay for one.
    const taken = { ...cached, at: now, day, count: count + 1, error: '' };
    await env.X_CACHE.put('x', JSON.stringify(taken));
    try {
      const fresh = { ...(await askGrok(env, cached.model)), at: now, fetched: now, day, count: count + 1, error: '' };
      await env.X_CACHE.put('x', JSON.stringify(fresh));
      return fresh;
    } catch (e) {
      // Keep the old posts, note the problem, and allow another try in 15 minutes.
      const failed = { ...taken, at: now - ttl + 15 * 60000, error: String(e.message || e).slice(0, 160) };
      await env.X_CACHE.put('x', JSON.stringify(failed));
      return failed;
    }
  })().finally(() => { pendingX = null; });
  return pendingX;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/cuba') return aircraft(url, ctx);
    if (url.pathname === '/x') return json(await xPosts(env), 60);
    return new Response('Use /cuba or /x', { status: 404 });
  },
};
