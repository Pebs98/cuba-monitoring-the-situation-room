#!/usr/bin/env node
// Collector: reads every source in sources.mjs plus a few signal APIs and writes
// data/news.json, data/signals.json, data/planes.json and data/status.json.
// Needs Node 20 or newer. No dependencies. One failing source never stops the run.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCES, TAGS, FLASH, MAJOR } from './sources.mjs';
import { X_PRIORITY } from '../assets/directory.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const STATE = path.join(ROOT, '.state'); // restored between runs by the workflow cache
const UA = 'Mozilla/5.0 (compatible; situation-room-collector/1.0)';
const KEEP_HOURS = 72;
const MAX_ITEMS = 700;
const now = Date.now();

// ---------- helpers ----------

async function get(url, { timeout = 20000, headers = {} } = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: '*/*', ...headers },
    signal: AbortSignal.timeout(timeout),
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

async function getText(url, opts) {
  const res = await get(url, opts);
  const buf = Buffer.from(await res.arrayBuffer());
  const head = buf.subarray(0, 200).toString('latin1');
  const charset =
    (res.headers.get('content-type') || '').match(/charset=([\w-]+)/i)?.[1] ||
    head.match(/encoding=["']([\w-]+)["']/i)?.[1] ||
    'utf-8';
  try {
    return new TextDecoder(charset.toLowerCase()).decode(buf);
  } catch {
    return buf.toString('utf8');
  }
}

const getJson = async (url, opts) => (await get(url, opts)).json();

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', Uuml: 'Ü',
  iquest: '¿', iexcl: '¡', laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’',
  ndash: '–', mdash: '—', hellip: '…',
};

export function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&(\w+);/g, (m, n) => NAMED[n] ?? m);
}

export function plain(html = '') {
  let s = html.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  s = decodeEntities(s); // feeds often escape their HTML
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ');
  return decodeEntities(s).replace(/\s+/g, ' ').trim();
}

const why = (e) => {
  const code = String(e?.cause?.code || e?.message || e);
  if (/TIMEOUT|aborted|timeout/i.test(code)) return 'timed out';
  if (/ENOTFOUND/.test(code)) return 'address not found';
  if (/fetch failed|ECONNRESET|ECONNREFUSED/.test(code)) return 'could not connect';
  if (/HEADERS_OVERFLOW/.test(code)) return 'reply headers too large';
  return code.slice(0, 120);
};

const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : '';
}

export function parseFeed(xml) {
  const atom = !/<rss[\s>]/i.test(xml) && /<feed[\s>]/i.test(xml);
  const blocks = xml.match(atom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi) || [];
  return blocks.map((b) => {
    let link = '';
    if (atom) {
      const links = [...b.matchAll(/<link\b([^>]*)>/gi)].map((m) => m[1]);
      const pick = links.find((a) => /rel=["']alternate["']/i.test(a)) || links.find((a) => !/rel=/i.test(a)) || links[0] || '';
      link = pick.match(/href=["']([^"']+)["']/i)?.[1] || '';
    } else {
      link = plain(tag(b, 'link')) || plain(tag(b, 'guid'));
    }
    const date = plain(tag(b, 'pubDate') || tag(b, 'dc:date') || tag(b, 'published') || tag(b, 'updated'));
    const srcTag = b.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i);
    return {
      title: plain(tag(b, 'title')),
      url: decodeEntities(link.trim()),
      ts: Date.parse(date) || null,
      summary: plain(tag(b, 'description') || tag(b, 'summary') || tag(b, 'content:encoded') || tag(b, 'content')),
      publisher: srcTag ? plain(srcTag[1]) : '',
    };
  });
}

export function parseTelegram(html, channel) {
  const out = [];
  for (const chunk of html.split('tgme_widget_message_wrap').slice(1)) {
    const post = chunk.match(/data-post="([^"]+)"/)?.[1];
    const text = chunk.match(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/)?.[1];
    const time = chunk.match(/<time[^>]*datetime="([^"]+)"/)?.[1];
    if (!post || !text) continue;
    const body = plain(text).replace(/\s*VER (NOTICIA|VIDEO) ▶️.*$/u, '').replace(/(\s*#[\p{L}\p{N}_]+)+\s*$/u, '').trim();
    if (!body) continue;
    out.push({ title: clip(body, 240), url: `https://t.me/${post}`, ts: Date.parse(time) || null, summary: '', publisher: '' });
  }
  return out;
}

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const aboutCuba = (s) => /\b(cuba|cuban[ao]?s?|habana|havana|guant[aá]namo|d[ií]az-canel)\b/i.test(s);

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

// ---------- Grok: X posts through the xAI API ----------
// Optional and paid. Runs only when the XAI_API_KEY environment variable is set, and at most
// once every XAI_EVERY_MIN minutes (default 60) to keep the bill small.

const GROK_STATE = path.join(STATE, 'grok.json');
const GROK_EVERY_MS = (Number(process.env.XAI_EVERY_MIN) || 60) * 60000;
const POST_SHAPE =
  'Return ONLY a JSON array, with no prose and no code fence, newest first. Each object: ' +
  '{"handle": "account handle without @", "text": "the post text, verbatim, in its original language, at most 280 characters", ' +
  '"url": "https://x.com/<handle>/status/<id>", "posted_at": "ISO 8601 UTC time"}. ' +
  'Never invent, merge or paraphrase a post. If you find nothing, return [].';

async function grokPosts(mode) {
  const key = process.env.XAI_API_KEY;
  const base = process.env.XAI_BASE_URL || 'https://api.x.ai/v1';
  const st = readJson(GROK_STATE, {});
  const from_date = new Date(now - 864e5).toISOString().slice(0, 10);
  const prompt =
    mode === 'accounts'
      ? `Search X for posts published in the last 24 hours by these accounts: ${X_PRIORITY.map((x) => '@' + x).join(', ')}. ` +
        `Keep only posts that concern Cuba or United States policy toward Cuba, at most 25. ${POST_SHAPE}`
      : 'Search X for posts from the last 6 hours about unconfirmed developments in or around Cuba: military movements, ships or aircraft near the island, ' +
        'strikes, blackouts, protests, internet cuts, arrests, evacuations, airspace or flight changes. Prefer accounts that report from Cuba or track ' +
        `ships and aircraft. Skip opinion, jokes and reposts of mainstream headlines. At most 20. ${POST_SHAPE}`;
  const tool = mode === 'accounts' ? { type: 'x_search', allowed_x_handles: X_PRIORITY, from_date } : { type: 'x_search', from_date };
  const models = [...new Set([process.env.XAI_MODEL, st.model, 'grok-4-1-fast', 'grok-4-fast', 'grok-4'].filter(Boolean))];
  let err = 'no model tried';
  for (const model of process.env.XAI_MODEL ? [process.env.XAI_MODEL] : models) {
    const res = await fetch(`${base}/responses`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: [{ role: 'user', content: prompt }], tools: [tool] }),
      signal: AbortSignal.timeout(170000),
    });
    if (!res.ok) {
      err = `HTTP ${res.status} with model ${model}`;
      if ([400, 404, 422].includes(res.status)) continue; // likely an unknown model name: try the next
      throw new Error(err);
    }
    const j = await res.json();
    const text = j.output_text || (j.output || []).flatMap((o) => o.content || []).map((c) => c.text || '').join('');
    const m = text.match(/\[[\s\S]*\]/);
    if (!m) throw new Error('Grok did not return a list');
    fs.writeFileSync(GROK_STATE, JSON.stringify({ ...readJson(GROK_STATE, {}), model, [mode]: now }));
    return JSON.parse(m[0])
      .filter((p) => p && p.text && p.handle)
      .map((p) => {
        const handle = String(p.handle).replace(/^@/, '');
        return {
          title: clip(String(p.text).replace(/\s+/g, ' ').trim(), 300),
          url: /^https:\/\/(x|twitter)\.com\/[^/]+\/status\/\d+/.test(p.url || '') ? p.url : `https://x.com/${handle}`,
          ts: Date.parse(p.posted_at) || null,
          summary: '',
          publisher: `@${handle}`,
        };
      });
  }
  throw new Error(err);
}

// ---------- news ----------

async function readSource(src) {
  if (src.kind === 'rss') {
    let items = parseFeed(await getText(src.url));
    if (src.google) {
      items = items.map((it) => {
        const pub = it.publisher;
        const title = pub && it.title.endsWith(` - ${pub}`) ? it.title.slice(0, -pub.length - 3) : it.title;
        return { ...it, title, summary: '' }; // Google's description repeats the headline
      });
    }
    if (src.id === 'marti') items = items.map((it) => ({ ...it, title: it.title.replace(/ - Mart[ií] Noticias$/i, ''), summary: '', publisher: '' }));
    return items;
  }
  if (src.kind === 'telegram') return parseTelegram(await getText(`https://t.me/s/${src.channel}`), src.channel);
  if (src.kind === 'bluesky') {
    const j = await getJson(`https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(src.query)}&lang=${src.lang}&sort=latest&limit=40`);
    return (j.posts || []).map((p) => ({
      title: clip(plain(p.record?.text || ''), 280),
      url: `https://bsky.app/profile/${p.author?.handle}/post/${String(p.uri).split('/').pop()}`,
      ts: Date.parse(p.record?.createdAt) || null,
      summary: '',
      publisher: `@${p.author?.handle}`,
    }));
  }
  if (src.kind === 'mastodon') {
    const j = await getJson(`https://${src.host}/api/v1/timelines/tag/${src.tag}?limit=30`);
    return j.map((s) => ({
      title: clip(plain(s.content || ''), 280),
      url: s.url,
      ts: Date.parse(s.created_at) || null,
      summary: '',
      publisher: `@${s.account?.acct}`,
    }));
  }
  if (src.kind === 'grok') return grokPosts(src.mode);
  throw new Error(`unknown kind ${src.kind}`);
}

async function collectNews(prevStatus) {
  const previous = readJson(path.join(STATE, 'news.json'), null) || readJson(path.join(DATA, 'news.json'), { items: [] });
  const byKey = new Map();
  for (const it of previous.items || []) byKey.set(it.id, it);
  const status = [];

  const results = await Promise.all(
    SOURCES.map(async (src) => {
      const t0 = Date.now();
      if (src.kind === 'grok') {
        if (!process.env.XAI_API_KEY) return { src, skip: 'Not set up. Add the XAI_API_KEY secret to turn this on' };
        if (now - (readJson(GROK_STATE, {})[src.mode] || 0) < GROK_EVERY_MS) return { src, wait: true };
      }
      try {
        const items = await readSource(src);
        return { src, items, ms: Date.now() - t0 };
      } catch (e) {
        return { src, error: why(e), ms: Date.now() - t0 };
      }
    }),
  );

  for (const { src, items, error, ms, skip, wait } of results) {
    const prev = prevStatus.find((s) => s.id === src.id);
    if (wait && prev) { status.push(prev); continue; } // between paid runs: keep the last result
    if (skip || wait) { status.push({ id: src.id, name: src.name, group: src.lane, ok: false, off: true, count: 0, ms: 0, error: skip || 'Waiting for its next run', lastOk: prev?.lastOk || null }); continue; }
    const social = ['bluesky', 'mastodon', 'grok'].includes(src.kind);
    let kept = 0;
    const parsed = (items || []).length;
    for (const raw of items || []) {
      if (!raw.title || !raw.url) continue;
      const text = `${raw.title} ${raw.summary}`;
      if (src.filter && !aboutCuba(text)) continue;
      // Open social search is noisy: keep posts that mention Cuba and say something.
      if ((src.kind === 'bluesky' || src.kind === 'mastodon') && (!aboutCuba(text) || raw.title.length < 80 || /^(https?:\/\/|www\.)/i.test(raw.title))) continue;
      const ts = raw.ts && raw.ts <= now + 3600e3 ? raw.ts : now;
      if (now - ts > (src.keepDays ? src.keepDays * 24 : KEEP_HOURS) * 3600e3) continue;
      const id = norm(raw.title).slice(0, 90);
      if (!id) continue;
      kept++;
      const old = byKey.get(id);
      // A headline already seen keeps its first sighting; a dedicated outlet wins over a search hit.
      if (old && !(old.google && !src.google)) continue;
      const pub = norm(raw.publisher || '');
      const major = !src.google || !!src.trusted || MAJOR.some((m) => pub === norm(m) || pub.startsWith(norm(m) + ' '));
      const tags = Object.entries(TAGS).filter(([, re]) => re.test(text)).map(([k]) => k);
      byKey.set(id, {
        id,
        title: clip(raw.title, 300),
        url: raw.url,
        source: src.id,
        sourceName: (src.google || social) && raw.publisher ? raw.publisher : src.name,
        via: src.google ? 'Google News' : social ? src.name : '',
        lane: src.lane,
        lang: src.lang,
        ts: new Date(ts).toISOString(),
        firstSeen: old?.firstSeen || new Date(now).toISOString(),
        summary: clip(raw.summary || '', 260),
        tags,
        flash: FLASH.test(text) && (src.lane === 'rumor' || major),
        major,
        kind: src.kind,
        google: !!src.google,
        keepUntil: src.keepDays ? new Date(ts + src.keepDays * 864e5).toISOString() : undefined,
      });
    }
    status.push({
      id: src.id,
      name: src.name,
      group: src.lane,
      ok: !error && parsed > 0,
      count: kept,
      ms,
      error: error || (parsed ? '' : src.kind === 'grok' ? 'no matching posts this run' : 'feed returned no items'),
      lastOk: !error && parsed > 0 ? new Date(now).toISOString() : prev?.lastOk || null,
    });
  }

  const items = [...byKey.values()]
    .filter((it) => (it.keepUntil ? Date.parse(it.keepUntil) > now : now - Date.parse(it.ts) <= KEEP_HOURS * 3600e3))
    .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts))
    .slice(0, MAX_ITEMS);
  return { news: { generatedAt: new Date(now).toISOString(), items }, status };
}

// ---------- signals ----------

const SIGNALS = {
  async quakes() {
    const start = new Date(now - 14 * 864e5).toISOString().slice(0, 10);
    const j = await getJson(
      `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${start}&minlatitude=17&maxlatitude=25&minlongitude=-87&maxlongitude=-72&minmagnitude=2.5&orderby=time`,
    );
    return {
      items: j.features.slice(0, 40).map((f) => ({
        mag: f.properties.mag,
        place: f.properties.place,
        ts: new Date(f.properties.time).toISOString(),
        url: f.properties.url,
        lon: f.geometry.coordinates[0],
        lat: f.geometry.coordinates[1],
        depthKm: f.geometry.coordinates[2],
      })),
    };
  },

  async weather() {
    const places = [
      ['Havana', 23.13, -82.38],
      ['Santiago de Cuba', 20.02, -75.83],
      ['Guantánamo Bay', 19.91, -75.15],
    ];
    const j = await getJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${places.map((p) => p[1])}&longitude=${places.map((p) => p[2])}` +
        '&current=temperature_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code,precipitation&wind_speed_unit=kn&timezone=America%2FHavana',
    );
    const arr = Array.isArray(j) ? j : [j];
    return {
      places: arr.map((p, i) => ({
        name: places[i][0],
        tempC: p.current.temperature_2m,
        windKt: p.current.wind_speed_10m,
        gustKt: p.current.wind_gusts_10m,
        windDir: p.current.wind_direction_10m,
        code: p.current.weather_code,
        rainMm: p.current.precipitation,
      })),
    };
  },

  // IODA: Internet Outage Detection and Analysis, Georgia Tech. Connectivity signals for Cuba.
  async internet() {
    const until = Math.floor(now / 1000);
    const from = until - 7 * 86400;
    const j = await getJson(`https://api.ioda.inetintel.cc.gatech.edu/v2/signals/raw/country/CU?from=${from}&until=${until}`, { timeout: 30000 });
    const found = [];
    (function walk(v) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') {
        if (Array.isArray(v.values) && v.datasource) found.push(v);
        else Object.values(v).forEach(walk);
      }
    })(j);
    const series = [];
    for (const s of found) {
      if (!['bgp', 'ping-slash24'].includes(s.datasource)) continue;
      const step = s.step || s.nativeStep || 300;
      let pts = s.values.map((v, i) => [(s.from + i * step) * 1000, v]).filter((p) => typeof p[1] === 'number');
      if (pts.length < 10) continue;
      const stride = Math.ceil(pts.length / 340);
      if (stride > 1) pts = pts.filter((_, i) => i % stride === 0 || i === pts.length - 1);
      const sorted = pts.map((p) => p[1]).sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)] || 1;
      series.push({
        source: s.datasource,
        median,
        latestPct: Math.round((pts[pts.length - 1][1] / median) * 100),
        points: pts.map(([t, v]) => [t, Math.round((v / median) * 1000) / 10]),
      });
    }
    if (!series.length) throw new Error('no usable series');
    return { series };
  },

  // GDELT: Global Database of Events, Language and Tone. Share of world news coverage mentioning Cuba.
  async attention() {
    const j = await getJson('https://api.gdeltproject.org/api/v2/doc/doc?query=cuba&mode=timelinevol&format=json&timespan=7d', { timeout: 30000 });
    const data = j.timeline?.[0]?.data || [];
    const points = data
      .map((d) => {
        const m = String(d.date).match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/);
        return m ? [Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]), Number(d.value)] : null;
      })
      .filter(Boolean);
    if (points.length < 5) throw new Error('no timeline');
    // Hourly points are noisy: average into 3-hour buckets.
    const buckets = new Map();
    for (const [t, v] of points) {
      const k = Math.floor(t / 108e5) * 108e5;
      const b = buckets.get(k) || [0, 0];
      b[0] += v; b[1]++;
      buckets.set(k, b);
    }
    return { points: [...buckets].map(([t, [s, n]]) => [t, Math.round((s / n) * 1000) / 1000]) };
  },

  async markets() {
    const j = await getJson('https://gamma-api.polymarket.com/public-search?q=cuba&limit_per_type=30&events_status=active');
    const items = [];
    for (const ev of j.events || []) {
      for (const m of ev.markets || []) {
        if (m.closed || m.active === false) continue;
        const text = `${ev.title} ${m.question}`.replace(/mark cuban/gi, '');
        if (!aboutCuba(text)) continue;
        let prices, outcomes;
        try {
          prices = typeof m.outcomePrices === 'string' ? JSON.parse(m.outcomePrices) : m.outcomePrices;
          outcomes = typeof m.outcomes === 'string' ? JSON.parse(m.outcomes) : m.outcomes;
        } catch {
          continue;
        }
        const yes = outcomes?.findIndex((o) => /^yes$/i.test(o));
        if (yes == null || yes < 0 || !prices?.[yes]) continue;
        items.push({
          question: m.question || ev.title,
          prob: Math.round(Number(prices[yes]) * 1000) / 10,
          volume: Math.round(Number(m.volume || m.volumeNum || 0)),
          ends: m.endDate || ev.endDate || null,
          url: `https://polymarket.com/event/${ev.slug}`,
        });
      }
    }
    if (!items.length) throw new Error('no open Cuba markets found');
    items.sort((a, b) => b.volume - a.volume);
    return { items: items.slice(0, 8) };
  },

  // NHC: National Hurricane Center.
  async storms() {
    const j = await getJson('https://www.nhc.noaa.gov/CurrentStorms.json');
    return {
      items: (j.activeStorms || [])
        .filter((s) => /^al/i.test(s.id || '') || /atlantic/i.test(s.binNumber || ''))
        .map((s) => ({ name: s.name, kind: s.classification, windKt: Number(s.intensity) || null, lat: s.latitudeNumeric, lon: s.longitudeNumeric })),
    };
  },
};

const SIGNAL_NAMES = {
  quakes: 'Earthquakes (US Geological Survey)',
  weather: 'Weather (Open-Meteo)',
  internet: 'Internet connectivity (IODA)',
  attention: 'News attention (GDELT)',
  markets: 'Prediction markets (Polymarket)',
  storms: 'Tropical storms (National Hurricane Center)',
};

async function collectSignals(prevStatus) {
  const previous = readJson(path.join(STATE, 'signals.json'), {});
  const out = { generatedAt: new Date(now).toISOString() };
  const status = [];
  await Promise.all(
    Object.entries(SIGNALS).map(async ([key, fn]) => {
      const t0 = Date.now();
      const prev = prevStatus.find((s) => s.id === `sig-${key}`);
      try {
        out[key] = { ok: true, at: new Date(now).toISOString(), ...(await fn()) };
        status.push({ id: `sig-${key}`, name: SIGNAL_NAMES[key], group: 'signal', ok: true, count: 1, ms: Date.now() - t0, error: '', lastOk: new Date(now).toISOString() });
      } catch (e) {
        // Keep the last good reading, marked with its own timestamp, so a blip does not blank the panel.
        out[key] = previous[key]?.at ? { ...previous[key], ok: false } : { ok: false };
        status.push({ id: `sig-${key}`, name: SIGNAL_NAMES[key], group: 'signal', ok: false, count: 0, ms: Date.now() - t0, error: why(e), lastOk: prev?.lastOk || null });
      }
    }),
  );
  return { signals: out, status };
}

// ---------- aircraft snapshot (fallback for browsers that cannot reach a live provider) ----------

export const WATCH = { s: 18.5, n: 25.2, w: -86.5, e: -73 };
export const REGION = { s: 15, n: 30, w: -92, e: -68 };
const POINTS = [[22.6, -82.6], [21.5, -78.6], [20.3, -74.9]];
const inBox = (a, b) => a.lat >= b.s && a.lat <= b.n && a.lon >= b.w && a.lon <= b.e;

async function collectPlanes(prevStatus) {
  const t0 = Date.now();
  const prev = prevStatus.find((s) => s.id === 'planes');
  const providers = [
    { host: 'opendata.adsb.fi', point: (la, lo) => `https://opendata.adsb.fi/api/v2/lat/${la}/lon/${lo}/dist/250`, mil: 'https://opendata.adsb.fi/api/v2/mil' },
    { host: 'api.adsb.lol', point: (la, lo) => `https://api.adsb.lol/v2/point/${la}/${lo}/250`, mil: 'https://api.adsb.lol/v2/mil' },
  ];
  for (const p of providers) {
    try {
      const seen = new Map();
      for (const [lat, lon] of POINTS) {
        const j = await getJson(p.point(lat, lon));
        for (const a of j.ac || j.aircraft || []) if (a.lat != null && inBox(a, WATCH)) seen.set(a.hex, a);
        await new Promise((r) => setTimeout(r, 1200)); // both ask for at most one request a second
      }
      const mil = await getJson(p.mil);
      for (const a of mil.ac || mil.aircraft || []) if (a.lat != null && inBox(a, REGION)) seen.set(a.hex, { ...a, dbFlags: (a.dbFlags || 0) | 1 });
      const ac = [...seen.values()].map((a) => ({
        hex: a.hex, flight: (a.flight || '').trim(), r: a.r || '', t: a.t || '', desc: a.desc || '',
        lat: a.lat, lon: a.lon, alt_baro: a.alt_baro ?? null, gs: a.gs ?? null, track: a.track ?? null,
        squawk: a.squawk || '', dbFlags: a.dbFlags || 0,
      }));
      return {
        planes: { generatedAt: new Date().toISOString(), provider: p.host, ac },
        status: [{ id: 'planes', name: 'Aircraft snapshot', group: 'signal', ok: true, count: ac.length, ms: Date.now() - t0, error: '', lastOk: new Date(now).toISOString() }],
      };
    } catch (e) {
      var lastErr = why(e);
    }
  }
  return {
    planes: readJson(path.join(STATE, 'planes.json'), { generatedAt: null, provider: null, ac: [] }),
    status: [{ id: 'planes', name: 'Aircraft snapshot', group: 'signal', ok: false, count: 0, ms: Date.now() - t0, error: lastErr, lastOk: prev?.lastOk || null }],
  };
}

// ---------- main ----------

async function main() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.mkdirSync(STATE, { recursive: true });
  const prevStatus = readJson(path.join(STATE, 'status.json'), { sources: [] }).sources || [];

  const [n, s, p] = await Promise.all([collectNews(prevStatus), collectSignals(prevStatus), collectPlanes(prevStatus)]);
  const status = { generatedAt: new Date(now).toISOString(), sources: [...n.status, ...s.status, ...p.status] };

  for (const [name, value] of [['news', n.news], ['signals', s.signals], ['planes', p.planes], ['status', status]]) {
    const body = JSON.stringify(value);
    fs.writeFileSync(path.join(DATA, `${name}.json`), body);
    fs.writeFileSync(path.join(STATE, `${name}.json`), body);
  }

  const bad = status.sources.filter((x) => !x.ok);
  console.log(`news items: ${n.news.items.length}, aircraft: ${p.planes.ac.length}, sources ok: ${status.sources.length - bad.length}/${status.sources.length}`);
  for (const b of bad) console.log(`  FAILED ${b.id}: ${b.error}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
