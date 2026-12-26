#!/usr/bin/env node
// Collector: reads every source in sources.mjs plus a few signal APIs and writes
// data/news.json, data/signals.json, data/planes.json and data/status.json.
// Needs Node 20 or newer. No dependencies. One failing source never stops the run.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCES, MAJOR } from './sources.mjs';
import { pointInRing, distNm } from '../assets/util.js';
import { attackMarket, chartedMarkets, countsAsPress, watchedMarkets } from '../assets/watch.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const STATE = path.join(ROOT, '.state'); // restored between runs by the workflow cache
const UA = 'Mozilla/5.0 (compatible; situation-room-collector/1.0)';
const KEEP_HOURS = 72;
const MAX_ITEMS = 1000;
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

const codePoint = (n) => (n >= 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ''); // junk numbers become nothing

export function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => codePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => codePoint(Number(d)))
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
  if (/fetch failed|ECONNRESET|ECONNREFUSED|UND_ERR_SOCKET/.test(code)) return 'could not connect';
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
const MAJOR_NAMES = MAJOR.map(norm);
const aboutCuba = (s) => /\b(cuba|cuban[ao]?s?|habana|havana|guant[aá]namo|d[ií]az-canel)\b/i.test(s);

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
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
  throw new Error(`unknown kind ${src.kind}`);
}

async function collectNews(prevStatus) {
  const previous = readJson(path.join(STATE, 'news.json'), { items: [] }); // not from data/, which holds a cut-down copy
  const byKey = new Map();
  for (const it of previous.items || []) byKey.set(it.id, it);
  const status = [];

  const read = async (src) => {
    const t0 = Date.now();
    try {
      const items = await readSource(src);
      return { src, items, ms: Date.now() - t0 };
    } catch (e) {
      return { src, error: why(e), ms: Date.now() - t0 };
    }
  };
  const others = Promise.all(SOURCES.filter((s) => !s.google).map(read)); // awaited below

  // Google News turns away bursts, so its searches run one at a time, and only every 15 minutes.
  // They run while the other sources are being read, so one slow source does not hold them up.
  const googleFile = path.join(STATE, 'google.json');
  const googleDue = now - (readJson(googleFile, {}).at || 0) >= 14 * 60000;
  let blocked = false;
  const google = [];
  for (const src of SOURCES.filter((s) => s.google)) {
    if (!googleDue || blocked) {
      google.push({ src, wait: true });
      continue;
    }
    if (google.length) await new Promise((res) => setTimeout(res, 1500));
    const r = await read(src);
    google.push(r);
    if (/HTTP (429|503)/.test(r.error || '')) blocked = true; // told to slow down: leave the rest for the next turn
  }
  const results = [...(await others), ...google]; // in this order: a dedicated outlet is entered before a search hit
  if (googleDue) fs.writeFileSync(googleFile, JSON.stringify({ at: now }));

  for (const { src, items, error, ms, wait } of results) {
    const prev = prevStatus.find((s) => s.id === src.id);
    if (wait) {
      // Not this source's turn: its earlier items stay, and so does its last result.
      status.push(prev || { id: src.id, name: src.name, group: src.lane, ok: false, off: true, count: 0, ms: 0, error: 'Waiting for its first turn', lastOk: null });
      continue;
    }
    const social = ['bluesky', 'mastodon'].includes(src.kind);
    let kept = 0;
    const parsed = (items || []).length;
    for (const raw of items || []) {
      if (!raw.title || !raw.url) continue;
      // A wire dateline such as "La Habana, 26 dic (Prensa Latina)" does not make a story about Cuba.
      if (src.filter && !aboutCuba(`${raw.title} ${raw.summary.replace(/^[^()]{0,60}\([^()]{2,30}\)\s*/, '')}`)) continue;
      // Open social search is noisy: keep posts that mention Cuba and say something.
      if (social && (!aboutCuba(raw.title) || raw.title.length < 80 || /^(https?:\/\/|www\.)/i.test(raw.title))) continue;
      if (!raw.ts || raw.ts > now + 3600e3) continue; // undated or future-dated: it would keep coming back as new
      const ts = Math.min(raw.ts, now);
      if (now - ts > (src.keepDays ? src.keepDays * 24 : KEEP_HOURS) * 3600e3) continue;
      const id = norm(raw.title).slice(0, 90);
      if (!id) continue;
      kept++;
      const old = byKey.get(id);
      // A headline already seen keeps its first sighting. Two exceptions: a dedicated outlet wins over a
      // search hit, and a press item wins over a social post. A social post never replaces a press item.
      const press = src.lane !== 'rumor';
      if (old && !(press && (old.lane === 'rumor' || (old.google && !src.google)))) continue;
      const pub = norm(raw.publisher || '');
      const major = !src.google || !!src.trusted || MAJOR_NAMES.some((m) => pub === m || pub.startsWith(`${m} `));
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
      error: error || (parsed ? '' : 'feed returned no items'),
      lastOk: !error && parsed > 0 ? new Date(now).toISOString() : prev?.lastOk || null,
    });
  }

  const live = [...byKey.values()]
    .filter((it) => (it.keepUntil ? Date.parse(it.keepUntil) > now : now - Date.parse(it.ts) <= KEEP_HOURS * 3600e3))
    .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
  // The cap trims the oldest ordinary items first. Long-kept official items are few and stay.
  const items = [...live.filter((it) => !it.keepUntil).slice(0, MAX_ITEMS), ...live.filter((it) => it.keepUntil)].sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
  return { news: { generatedAt: new Date(now).toISOString(), items }, status };
}

// What the page and the relay read: items that can count as reports or official words, with only the
// fields those two use. Rumors, social posts and minor outlets stay in .state, where they still settle
// which source a headline belongs to.
function publishedNews(news) {
  const items = news.items
    .filter((i) => countsAsPress(i) || i.lane === 'official')
    .map(({ title, url, sourceName, lane, lang, ts, summary, major }) => ({ title, url, sourceName, lane, lang, ts, summary: summary || undefined, major: major === false ? false : undefined }));
  return { generatedAt: news.generatedAt, items };
}

// ---------- signals ----------

const SIGNALS = {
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
      let pts = s.values.map((v, i) => [(s.from + i * step) * 1000, v]).filter((p) => Number.isFinite(p[1]));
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
    return { series: [series.find((s) => s.source === 'bgp') || series[0]] }; // the page reads one, bgp when there is one
  },

  // Polymarket: open markets about Cuba, their price histories, odds by deadline and the largest bets.
  async markets() {
    const j = await getJson('https://gamma-api.polymarket.com/public-search?q=cuba&limit_per_type=30&events_status=active');
    const items = [];
    const ladders = [];
    const yesPrice = (m) => {
      try {
        const prices = typeof m.outcomePrices === 'string' ? JSON.parse(m.outcomePrices) : m.outcomePrices;
        const outcomes = typeof m.outcomes === 'string' ? JSON.parse(m.outcomes) : m.outcomes;
        const yes = outcomes?.findIndex((o) => /^yes$/i.test(o));
        if (yes == null || yes < 0 || prices?.[yes] == null) return null;
        const tokens = typeof m.clobTokenIds === 'string' ? JSON.parse(m.clobTokenIds) : m.clobTokenIds || [];
        return { prob: Math.round(Number(prices[yes]) * 1000) / 10, token: tokens[yes] || null };
      } catch {
        return null;
      }
    };
    for (const ev of j.events || []) {
      const open = (ev.markets || []).filter((m) => !m.closed && m.active !== false && aboutCuba(`${ev.title} ${m.question}`.replace(/mark cuban/gi, '')));
      const steps = [];
      for (const m of open) {
        const y = yesPrice(m);
        if (!y) continue;
        // The rules as the market states them, cut to the sentence or two that say what counts as yes.
        const rules = plain(m.description || '').split(/(?<=\.)\s+/).slice(0, 2).join(' ');
        items.push({
          question: m.question || ev.title,
          prob: y.prob,
          volume: Math.round(Number(m.volume || m.volumeNum || 0)),
          volume24: Math.round(Number(m.volume24hr || 0)),
          ends: m.endDate || ev.endDate || null,
          url: `https://polymarket.com/event/${ev.slug}`,
          rules: clip(rules, 330),
          token: y.token,
          condition: m.conditionId || null,
          change24: Number.isFinite(Number(m.oneDayPriceChange)) && m.oneDayPriceChange != null ? Math.round(Number(m.oneDayPriceChange) * 1000) / 10 : null,
        });
        steps.push({ label: m.groupItemTitle || '', ends: m.endDate || null, prob: y.prob, volume24: Math.round(Number(m.volume24hr || 0)) });
      }
      // One question asked with several deadlines: the odds by date.
      if (steps.length >= 2 && steps.every((x) => x.ends)) {
        steps.sort((x, y) => Date.parse(x.ends) - Date.parse(y.ends));
        ladders.push({ title: ev.title.replace(/\s*by\s*\.{3}\??$/i, ''), url: `https://polymarket.com/event/${ev.slug}`, volume24: steps.reduce((n, x) => n + x.volume24, 0), steps });
      }
    }
    if (!items.length) throw new Error('no open Cuba markets found');
    items.sort((a, b) => b.volume - a.volume);
    const top = items.slice(0, 6);
    // Price history at four ranges, for the charts: a day in 10-minute steps, a week in 3-hour steps,
    // a month in 6-hour steps, and everything in 12-hour steps. Only for markets the page shows: the rest
    // need no history, or just the past day of it to spot sharp moves.
    const RANGES = { d: 'interval=1d&bucket_seconds=600', w: 'interval=1w&bucket_seconds=10800', m: 'interval=1m&bucket_seconds=21600', all: 'interval=max' };
    const shown = new Set([...chartedMarkets(top), attackMarket(top)]);
    const watched = new Set(watchedMarkets(top));
    for (const it of top) {
      const token = it.token;
      delete it.token;
      it.hist = {};
      if (!token) continue;
      const wanted = shown.has(it) ? Object.keys(RANGES) : watched.has(it) ? ['d'] : [];
      const read = await Promise.all(wanted.map(async (key) => {
        try {
          const h = await getJson(`https://data-api.polymarket.com/v2/prices-history?token_id=${token}&${RANGES[key]}`);
          let pts = (h.data || []).map((d) => [d.timestamp * 1000, Math.round(Number(d.price) * 1000) / 10]).filter((d) => Number.isFinite(d[0]) && Number.isFinite(d[1]));
          const stride = Math.ceil(pts.length / 240);
          if (stride > 1) pts = pts.filter((_, i) => i % stride === 0 || i === pts.length - 1);
          return pts.length > 1 ? [key, pts] : null;
        } catch {
          return null; // that range is left out
        }
      }));
      it.hist = Object.fromEntries(read.filter(Boolean));
      const dayAgo = (it.hist.w || []).filter((d) => d[0] <= now - 864e5).pop();
      if (dayAgo) it.change24 = Math.round((it.prob - dayAgo[1]) * 10) / 10;
    }

    // Largest bets. The feed has no size filter, so recent trades are read on every run and the big
    // ones are remembered for a day.
    const tradeFile = path.join(STATE, 'trades.json');
    const seen = readJson(tradeFile, { since: now, trades: [] });
    const byId = new Map(seen.trades.filter((t) => now - t.ts < 864e5).map((t) => [t.id, t]));
    for (const it of top.slice(0, 3)) {
      if (!it.condition) continue;
      try {
        const t = await getJson(`https://data-api.polymarket.com/v2/trades?condition_id=${it.condition}&limit=500`);
        for (const x of t.data || []) {
          const cash = Number(x.size) * Number(x.price);
          if (!(cash >= 1000)) continue;
          const id = `${x.transaction_hash}:${x.token_id}:${x.size}`;
          byId.set(id, { id, ts: x.timestamp * 1000, cash: Math.round(cash), side: x.side === 'SELL' ? 'sold' : 'bought', outcome: x.outcome === 'No' ? 'No' : 'Yes', price: Math.round(Number(x.price) * 1000) / 10, question: it.question, url: it.url });
        }
      } catch {
        /* keep what is already known */
      }
    }
    for (const it of top) delete it.condition;
    const trades = [...byId.values()].sort((a, b) => b.cash - a.cash).slice(0, 60);
    fs.writeFileSync(tradeFile, JSON.stringify({ since: Math.min(seen.since || now, now), trades }));
    ladders.sort((a, b) => b.volume24 - a.volume24);
    return {
      items: top,
      ladders: ladders.slice(0, 2),
      bigTrades: trades.slice(0, 8).map(({ id, ...t }) => t),
      tradesSince: new Date(Math.max(seen.since || now, now - 864e5)).toISOString(),
    };
  },

  // The State Department's advisory for Cuba, from its feed of all advisories. Level 4 is "do not travel".
  async travel() {
    const feed = parseFeed(await getText('https://travel.state.gov/_res/rss/TAsTWs.xml'));
    const it = feed.find((i) => /^Cuba\b/i.test(i.title) && /Level\s*\d/i.test(i.title));
    if (!it) throw new Error('no Cuba advisory in the feed');
    return { level: Number(it.title.match(/Level\s*(\d)/i)[1]), title: it.title, changed: it.ts ? new Date(it.ts).toISOString() : null, url: it.url };
  },
};

const SIGNAL_NAMES = {
  internet: 'Internet connectivity (IODA)',
  markets: 'Prediction markets (Polymarket)',
  travel: 'US travel advisory (State Department)',
};

// Minutes between readings of each signal. The collector runs more often than these sources change.
const SIGNAL_EVERY = { internet: 15, markets: 4, travel: 60 };

async function collectSignals(prevStatus) {
  const previous = readJson(path.join(STATE, 'signals.json'), {});
  const out = { generatedAt: new Date(now).toISOString() };
  const status = [];
  await Promise.all(
    Object.entries(SIGNALS).map(async ([key, fn]) => {
      const t0 = Date.now();
      const prev = prevStatus.find((s) => s.id === `sig-${key}`);
      const last = previous[key];
      if (last?.ok && prev && now - Date.parse(last.at) < SIGNAL_EVERY[key] * 60000 - 60000) {
        out[key] = last; // still fresh: not this signal's turn
        status.push(prev);
        return;
      }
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

// Reads the three circles that cover Cuba plus the military list. Throws if no provider answers.
export async function fetchAircraft() {
  const providers = [
    { host: 'opendata.adsb.fi', point: (la, lo) => `https://opendata.adsb.fi/api/v2/lat/${la}/lon/${lo}/dist/250`, mil: 'https://opendata.adsb.fi/api/v2/mil' },
    { host: 'api.adsb.lol', point: (la, lo) => `https://api.adsb.lol/v2/point/${la}/${lo}/250`, mil: 'https://api.adsb.lol/v2/mil' },
  ];
  let lastErr;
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
        squawk: a.squawk || '', dbFlags: a.dbFlags || 0, seen_pos: a.seen_pos ?? 0,
      }));
      return { provider: p.host, ac };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

async function collectPlanes(prevStatus) {
  const t0 = Date.now();
  const prev = prevStatus.find((s) => s.id === 'planes');
  try {
    const { provider, ac } = await fetchAircraft();
    return {
      planes: { generatedAt: new Date().toISOString(), provider, ac },
      status: [{ id: 'planes', name: 'Aircraft snapshot', group: 'signal', ok: true, count: ac.length, ms: Date.now() - t0, error: '', lastOk: new Date(now).toISOString() }],
    };
  } catch (e) {
    return {
      planes: readJson(path.join(STATE, 'planes.json'), { generatedAt: null, provider: null, ac: [] }),
      status: [{ id: 'planes', name: 'Aircraft snapshot', group: 'signal', ok: false, count: 0, ms: Date.now() - t0, error: why(e), lastOk: prev?.lastOk || null }],
    };
  }
}

// ---------- history: aircraft counts over time, so the page can compare now with a normal day ----------

function collectHistory(planes) {
  const file = path.join(STATE, 'history.json');
  const history = (readJson(file, { samples: [] }).samples || []).filter((h) => now - h.t < 14 * 864e5);
  const last = history[history.length - 1];
  if (planes.generatedAt && Date.parse(planes.generatedAt) > now - 5 * 60000 && (!last || now - last.t >= 14 * 60000)) {
    const cuba = readJson(path.join(DATA, 'basemap.json'), { features: [] }).features.find((f) => f.properties.a3 === 'CUB');
    const rings = cuba ? cuba.geometry.coordinates.map((p) => p[0]) : [];
    const verts = rings.flat();
    // Same test as the page: inside the coastline, or within 12 nautical miles of it.
    const over = (a) => rings.some((r) => pointInRing(a.lat, a.lon, r)) || verts.some((v, i) => i % 2 === 0 && distNm(a.lat, a.lon, v[1], v[0]) < 12);
    const mil = planes.ac.filter((a) => a.dbFlags & 1);
    const civil = planes.ac.filter((a) => !(a.dbFlags & 1));
    history.push({ t: now, mil: mil.length, civil: civil.length, civilOver: civil.filter(over).length });
  }
  return { generatedAt: new Date(now).toISOString(), samples: history };
}

// Only the last seven days are compared with (see baseline in watch.js), so only those are published.
const publishedHistory = (history) => ({ ...history, samples: history.samples.filter((h) => now - h.t < 7 * 864e5).map(({ t, mil, civilOver }) => ({ t, mil, civilOver })) });

// ---------- main ----------

async function main() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.mkdirSync(STATE, { recursive: true });
  const prevStatus = readJson(path.join(STATE, 'status.json'), { sources: [] }).sources || [];

  const [n, s, p] = await Promise.all([collectNews(prevStatus), collectSignals(prevStatus), collectPlanes(prevStatus)]);
  const status = { generatedAt: new Date(now).toISOString(), sources: [...n.status, ...s.status, ...p.status] };

  const history = collectHistory(p.planes);
  const all = { news: n.news, signals: s.signals, planes: p.planes, status, history };
  // The next run gets everything back. The page gets the same, less what it does not use.
  const published = { ...all, news: publishedNews(n.news), history: publishedHistory(history) };
  for (const name of Object.keys(all)) {
    fs.writeFileSync(path.join(STATE, `${name}.json`), JSON.stringify(all[name]));
    fs.writeFileSync(path.join(DATA, `${name}.json`), JSON.stringify(published[name]));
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
