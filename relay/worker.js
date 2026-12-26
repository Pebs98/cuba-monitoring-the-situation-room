// Relay for Cloudflare Workers (the free plan is enough). It holds two things the page cannot get
// by itself, inside one small Durable Object (a single always-consistent instance):
//
//   GET  /cuba    Latest aircraft positions, and a note that someone is watching.
//   GET  /wanted  Whether a page asked for aircraft in the last 10 minutes.
//   POST /ingest  New aircraft positions, from the GitHub workflow (needs the INGEST_TOKEN secret).
//                 Aircraft networks refuse requests from Cloudflare, so GitHub fetches and pushes them,
//                 and only while /wanted says someone is watching.
//   GET  /x       Posts from X, found by Grok (xAI API). Runs only when a page asks, so no credits are
//                 spent while nobody is looking. Each answer is kept for X_TTL_MIN minutes (default 120),
//                 with at most X_DAILY_MAX refreshes a day (default 6) and X_TOTAL_MAX ever (default 75).
//                 Needs XAI_API_KEY.
//
// If ALLOWED_ORIGIN is set, only requests from that site count as someone watching or may start a
// paid refresh. A determined outsider can fake that, which is why the total cap exists.

const X_HANDLES = ['DiazCanelB', 'BrunoRguezP', 'CubaMINREX', 'CarlosFdeCossio', 'SecRubio', 'WHAAsstSecty', 'USEmbCuba', 'Southcom', '14ymedio', 'MarioJPenton'];
const X_MODELS = ['grok-4-1-fast', 'grok-4-fast']; // the cheap search models only: never fall through to a dearer one
const WANTED_MS = 10 * 60000;

// A setting counts when it is a number, including 0. Anything else falls back to the default.
const setting = (v, fallback) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? fallback : Number(v));
const fromSite = (request, env) => !env.ALLOWED_ORIGIN || request.headers.get('Origin') === env.ALLOWED_ORIGIN;

const json = (body, maxAge = 0, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': maxAge ? `public, max-age=${maxAge}` : 'no-store' } });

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

export class Hub {
  constructor(state, env) {
    this.storage = state.storage;
    this.env = env;
    this.planes = { now: 0, ac: [] };
    this.wantedAt = 0;
    this.wantedSaved = 0;
    this.pendingX = null;
  }

  async fetch(request) {
    const url = new URL(request.url);
    // Cloudflare may put this object to sleep between requests, which empties its memory.
    // So what must outlive a nap is also written to its storage.
    if (url.pathname === '/cuba') {
      const now = Date.now();
      if (fromSite(request, this.env)) this.wantedAt = now;
      if (this.wantedAt === now && now - this.wantedSaved > 60000) {
        this.wantedSaved = now;
        await this.storage.put('wantedAt', now);
      }
      if (!this.planes.now) this.planes = (await this.storage.get('planes')) || this.planes;
      return json({ ...this.planes, ageMs: this.planes.now ? now - this.planes.now : null }, 5);
    }
    if (url.pathname === '/wanted') {
      const at = this.wantedAt || (await this.storage.get('wantedAt')) || 0;
      return json({ wanted: Date.now() - at < WANTED_MS });
    }
    if (url.pathname === '/ingest' && request.method === 'POST') {
      const token = this.env.INGEST_TOKEN;
      if (!token) return json({ error: 'The relay has no INGEST_TOKEN secret' }, 0, 503);
      if (request.headers.get('Authorization') !== `Bearer ${token}`) return json({ error: 'Wrong token' }, 0, 401);
      const body = await request.json().catch(() => null);
      if (!body || !Array.isArray(body.ac)) return json({ error: 'Expected {"ac": [...]}' }, 0, 400);
      this.planes = { now: Date.now(), ac: body.ac.slice(0, 800) };
      await this.storage.put('planes', this.planes);
      return json({ ok: true, count: this.planes.ac.length });
    }
    if (url.pathname === '/x') return json(await this.xPosts(fromSite(request, this.env)), 60);
    return new Response('Use /cuba, /wanted or /x', { status: 404 });
  }

  async xPosts(mayRefresh) {
    const env = this.env;
    const ttl = setting(env.X_TTL_MIN, 120) * 60000;
    const dailyMax = setting(env.X_DAILY_MAX, 6);
    const totalMax = setting(env.X_TOTAL_MAX, 75);
    const cached = (await this.storage.get('x')) || { at: 0, accounts: [], chatter: [] };
    const now = Date.now();
    if (now - cached.at < ttl || !mayRefresh) return cached;
    if (!env.XAI_API_KEY) return { ...cached, off: 'No Grok key is connected to the relay' };
    if (dailyMax <= 0 || totalMax <= 0) return { ...cached, off: 'X posts are switched off in the relay settings' };
    const day = new Date(now).toISOString().slice(0, 10);
    const count = cached.day === day ? cached.count || 0 : 0;
    const total = (await this.storage.get('xTotal')) || 0;
    if (total >= totalMax) return { ...cached, spent: true };
    if (count >= dailyMax) return { ...cached, capped: true };

    this.pendingX ||= (async () => {
      // Mark the refresh as taken before calling Grok, so parallel visitors do not each pay for one.
      const taken = { ...cached, at: now, day, count: count + 1, error: '' };
      await this.storage.put('x', taken);
      await this.storage.put('xTotal', total + 1);
      try {
        const fresh = { ...(await askGrok(env, cached.model)), at: now, fetched: now, day, count: count + 1, error: '' };
        await this.storage.put('x', fresh);
        return fresh;
      } catch (e) {
        // Keep the old posts, note the problem, and allow another try in an hour.
        const failed = { ...taken, at: now - ttl + Math.min(ttl, 60 * 60000), error: String(e.message || e).slice(0, 160) };
        await this.storage.put('x', failed);
        return failed;
      }
    })().finally(() => { this.pendingX = null; });
    return this.pendingX;
  }
}

export default {
  fetch(request, env) {
    return env.HUB.get(env.HUB.idFromName('main')).fetch(request);
  },
};
