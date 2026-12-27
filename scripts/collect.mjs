#!/usr/bin/env node
// Collector: reads every source in sources.mjs plus a few signal APIs and writes
// data/news.json, data/signals.json, data/planes.json and data/status.json.
// Needs Node 20 or newer. No dependencies. One failing source never stops the run.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCES, MAJOR } from './sources.mjs';
import { pointInRing, distNm } from '../assets/util.js';
import { roleKind } from '../assets/aircraft.js';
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
      // The market list and the price history are separate readings that can differ by a point or two.
      // The newest price in the history is the fresher one, so the headline figure follows it, and every
      // range ends on that same point: the number above a chart is always the number the line ends on.
      const newest = Object.values(it.hist).map((pts) => pts[pts.length - 1]).sort((x, y) => y[0] - x[0])[0];
      if (newest && now - newest[0] < 45 * 60000) {
        it.prob = newest[1];
        for (const pts of Object.values(it.hist)) if (pts[pts.length - 1][0] < newest[0]) pts.push(newest);
      }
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

  // Airspace notices from the FAA (Federal Aviation Administration), three kinds:
  //   advisories  traffic management advisories from its command centre that touch Miami, San Juan or
  //               the oceanic routes, each read for its stated reason
  //   tfrs        temporary flight restrictions in Florida and Puerto Rico
  //   kicz        international security notices, listed by country on one page
  // Each part can fail by itself. The reading fails only when all three do.
  async faa() {
    const stateFile = path.join(STATE, 'faa.json');
    const kept = readJson(stateFile, { details: {}, kicz: null });
    // Advisories already read are kept with their wording. Raising this number makes every one be read again.
    const WORDING = 3;
    if (kept.v !== WORDING) Object.assign(kept, { v: WORDING, details: {} });
    const out = { advisories: [], counts: {}, tfrs: [], kicz: { total: 0, cuba: [], nearby: [] }, parts: {} };
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    // The FAA writes in capitals and in codes. This puts its text in sentence case and swaps the codes
    // for the names of the airports and air traffic centres they stand for.
    const NAMES = {
      mia: 'Miami', fll: 'Fort Lauderdale', opf: 'Opa-locka', tmb: 'Miami Executive', hst: 'Homestead', eyw: 'Key West', pbi: 'Palm Beach', sua: 'Stuart',
      mco: 'Orlando', tpa: 'Tampa', rsw: 'Fort Myers', apf: 'Naples', srq: 'Sarasota', sju: 'San Juan', hav: 'Havana', nas: 'Nassau',
      zma: 'the Miami air traffic centre', zjx: 'the Jacksonville air traffic centre', zsu: 'the San Juan air traffic centre', zny: 'the New York air traffic centre',
      zdc: 'the Washington air traffic centre', zhu: 'the Houston air traffic centre', ztl: 'the Atlanta air traffic centre', dcc: 'the FAA command centre',
      bct: 'Boca Raton', iad: 'Washington Dulles', gso: 'Greensboro', atl: 'Atlanta', jfk: 'New York', dca: 'Washington',
      ga: 'private aircraft', sats: 'nearby smaller airports', ne: 'the north-east', fl: 'Florida', intl: 'international', dep: 'departures', arr: 'arrivals',
    };
    const PLAIN = new Set('route routes water props light metro miami tampa aircraft filed other going south north entry times valid flows these those their there which while under after until about above below being issued areas would could users pilot plans delay delays hours local point cross track every stuart avoid'.split(' '));
    const sentence = (t) => t.toLowerCase()
      .replace(/\bga a\/c\b/g, 'private aircraft').replace(/\ba\/c\b/g, 'aircraft').replace(/\bspecial ops\b/g, 'special operations')
      // Five-letter words that are not ordinary English are the names of navigation points, which stay in capitals.
      .replace(/\b[a-z]{5}\b/g, (w) => (PLAIN.has(w) ? w : w.toUpperCase()))
      .replace(/\b[a-z]{2,4}\b/g, (w) => NAMES[w] || w)
      .replace(/\b([a-z])(\d{2,3})\b/g, (m, l, d) => `route ${l.toUpperCase()}${d}`)
      .replace(/(^|[.!?]\s+)([a-z])/g, (m, x, y) => x + y.toUpperCase());

    try {
      const rows = [];
      // Advisories issued late yesterday can still be in force, so the first hours of a day read both lists.
      const days = new Date(now).getUTCHours() < 8 ? [now, now - 864e5] : [now];
      for (const t of days) {
        const day = new Date(t).toISOString().slice(0, 10);
        const html = await getText(`https://www.fly.faa.gov/adv/adv_list?whichAdvisories=ATCSCC&advisoryCategory=All&date=${day}&airflow=true&_airflow=on&ctop=true&_ctop=on&gStop=true&_gStop=on&gDelay=true&_gDelay=on&route=true&_route=on&other=true&_other=on`, { timeout: 30000 });
        for (const tr of html.match(/<tr[\s\S]*?<\/tr>/gi) || []) {
          const href = tr.match(/href="(\/adv\/adv_otherdis\?adv_date=\d{8}&(?:amp;)?advn=\d+)"/i)?.[1];
          if (!href) continue;
          const cells = (tr.match(/<td[\s\S]*?<\/td>/gi) || []).map(plain).filter(Boolean);
          if (cells.length < 5) continue;
          const [n, control, , title, sent] = cells;
          const m = sent.match(/(\d\d)\/(\d\d)\/(\d\d) (\d\d):(\d\d)/);
          rows.push({ key: `${day}-${n}-${sent}`, n, control, title, sent: m ? Date.UTC(2000 + Number(m[3]), Number(m[1]) - 1, Number(m[2]), Number(m[4]), Number(m[5])) : t, url: `https://www.fly.faa.gov${href.replace('&amp;', '&')}` });
        }
        await pause(500);
      }
      // Only route and airspace advisories that touch the region are read in full. Routine delay programmes are not.
      const wanted = rows.filter((r) => /ZMA|ZSU|\bMIA\b|CARIBBEAN|HAVANA|CUBA|GULF|FLORIDA|OCEANIC/i.test(`${r.control} ${r.title}`) && /FCA|ROUTE|CLOSURE|OCEANIC|SPECIAL|MILITARY|AIRSPACE|CUBA|HAVANA/i.test(r.title) && !/\bCNX\b|PROPOSED|FLOW PROGRAM|GROUND (DELAY|STOP)/i.test(r.title));
      let fetched = 0;
      for (const r of wanted) {
        if (kept.details[r.key] || fetched >= 12) continue;
        fetched++;
        const text = plain(await getText(r.url, { timeout: 20000 })).replace(/^[\s\S]*?(?=ATCSCC ADVZY)/, '').replace(/FAA\.gov Home[\s\S]*$/, '');
        const field = (name) => text.match(new RegExp(`${name}:\\s*(.*?)\\s+(?=[A-Z][A-Z /]{2,30}:|$)`))?.[1] || '';
        const reason = field('REASON');
        const remarks = field('REMARKS');
        const message = text.match(/MESSAGE:\s*([\s\S]*?)\s*(?:EFFECTIVE TIME:|$)/)?.[1] || '';
        const said = `${reason} ${remarks} ${message}`;
        const cause = /SPECIAL OP(ERATION)?S?\b|MILITARY|\bDOD\b|NATIONAL (DEFENSE|SECURITY)|LAW ENFORCEMENT/i.test(text) ? 'special'
          : /\bSPACE (LAUNCH|OPERATIONS?|VEHICLE)|\bLAUNCH|RE-?ENTRY|ROCKET|SPLASHDOWN/i.test(said) ? 'space'
          : /\bVIP\b|POTUS|PRESIDENTIAL/i.test(said) ? 'vip'
          : /WEATHER|THUNDERSTORM|WINDS?\b|CEILING|\bFOG\b|SNOW|\bICE\b/i.test(said) ? 'weather'
          : /VOLUME|DEMAND/i.test(said) ? 'volume'
          : /STAFFING|EQUIPMENT|RUNWAY|CONSTRUCTION|OUTAGE/i.test(said) ? 'routine' : 'other';
        // "EFFECTIVE TIME: 260200-270200" is day, hour and minute in UTC, in the month of the advisory.
        const eff = text.match(/EFFECTIVE TIME:\s*(\d{2})(\d{2})(\d{2})\s*-\s*(\d{2})(\d{2})(\d{2})/) || text.match(/VALID:[A-Z ]*?(\d{2})(\d{2})(\d{2})\s*TO\s*(\d{2})(\d{2})(\d{2})/);
        let ends = null;
        if (eff) {
          const sentAt = new Date(r.sent);
          let end = Date.UTC(sentAt.getUTCFullYear(), sentAt.getUTCMonth(), Number(eff[4]), Number(eff[5]), Number(eff[6]));
          if (end < r.sent - 20 * 864e5) end = Date.UTC(sentAt.getUTCFullYear(), sentAt.getUTCMonth() + 1, Number(eff[4]), Number(eff[5]), Number(eff[6]));
          ends = end;
        }
        kept.details[r.key] = {
          n: r.n, sent: r.sent, url: r.url, cause, ends,
          name: sentence((field('NAME') || r.title).replace(/^FCA\d+:/, '').replace(/_/g, ' ').trim().slice(0, 80)),
          why: (clip(sentence(remarks || message || reason).replace(/see dynamic list for updates\.?\s*/i, '').replace(/^event time:[\s\d/-]+/i, '').replace(/^constrained facilities:\s*[a-z/ ]+?\s(?=[a-z]{3} advises)/i, '').replace(/^./, (c) => c.toUpperCase()), 220)).replace(/([^.!?…])$/, '$1…'),
          extension: text.match(/PROBABILITY OF EXTENSION:\s*([A-Z]+)/)?.[1]?.toLowerCase() || null,
        };
        await pause(600);
      }
      for (const [k, d] of Object.entries(kept.details)) if (now - d.sent > 3 * 864e5) delete kept.details[k];
      // In force now: not yet ended, or with no stated end and sent in the past 12 hours. One per route name, the latest.
      const live = Object.values(kept.details).filter((d) => (d.ends ? d.ends > now : now - d.sent < 12 * 3600e3)).sort((a, b) => b.sent - a.sent);
      const byName = new Map();
      for (const d of live) if (!byName.has(d.name)) byName.set(d.name, d);
      for (const d of byName.values()) out.counts[d.cause] = (out.counts[d.cause] || 0) + 1;
      out.advisories = [...byName.values()].filter((d) => !['volume', 'weather', 'routine'].includes(d.cause)).slice(0, 12).map((d) => ({ ...d, sent: new Date(d.sent).toISOString(), ends: d.ends ? new Date(d.ends).toISOString() : null }));
      out.parts.advisories = true;
    } catch (e) {
      out.parts.advisories = why(e);
    }

    try {
      const list = await getJson('https://tfr.faa.gov/tfrapi/exportTfrList', { timeout: 20000 });
      out.tfrs = list
        .filter((x) => ['ZMA', 'ZJX', 'ZSU'].includes(x.facility) || ['FL', 'PR'].includes(x.state))
        .map((x) => {
          const m = String(x.creation_date || '').match(/(\d\d)\/(\d\d)\/(\d{4})/);
          return { id: x.notam_id, type: String(x.type || '').toLowerCase(), where: clip(String(x.description || ''), 120), created: m ? `${m[3]}-${m[1]}-${m[2]}` : null, url: `https://tfr.faa.gov/tfr3/?page=detail_${String(x.notam_id).replace('/', '_')}` };
        })
        .slice(0, 20);
      out.parts.tfrs = true;
    } catch (e) {
      out.parts.tfrs = why(e);
    }

    try {
      const html = await getText('https://www.faa.gov/air_traffic/publications/us_restrictions/', { timeout: 30000 });
      const seen = new Map();
      for (const m of html.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
        const title = plain(m[2]);
        const id = title.match(/KICZ\s+NOTAM\s+(A\d{4}\/\d{2})/i)?.[1];
        if (!id || seen.has(id)) continue;
        seen.set(id, { id, title: clip(title.replace(/\s*\(\s*PDF\s*\)\s*$/i, ''), 160), url: new URL(m[1], 'https://www.faa.gov/air_traffic/publications/us_restrictions/').href.replace(/ /g, '%20') });
      }
      // The first reading has nothing to compare with, so nothing in it counts as new.
      const first = !kept.kicz;
      kept.kicz ||= {};
      for (const k of seen.values()) {
        if (!(k.id in kept.kicz)) kept.kicz[k.id] = first ? 0 : now;
        k.firstSeen = kept.kicz[k.id] ? new Date(kept.kicz[k.id]).toISOString() : null;
      }
      const all = [...seen.values()];
      out.kicz.total = all.length;
      out.kicz.cuba = all.filter((k) => /cuba|havana|habana|MUFH/i.test(`${k.title} ${k.url}`));
      out.kicz.nearby = all.filter((k) => !out.kicz.cuba.includes(k) && /haiti|caribbean|miami|san[ _]juan|puerto[ _]rico|gulf[ _]of[ _](mexico|america)|bahamas|jamaica|dominican|MTEG|TJZS|KZMA|MKJK/i.test(`${k.title} ${k.url}`));
      out.parts.kicz = true;
    } catch (e) {
      out.parts.kicz = why(e);
    }

    fs.writeFileSync(stateFile, JSON.stringify(kept));
    if (!Object.values(out.parts).some((v) => v === true)) throw new Error(Object.values(out.parts).join('; '));
    return out;
  },

  // What other governments tell their citizens about travel to Cuba. Each is put on one four-step
  // scale: 0 no warning, 1 take care, 2 avoid non-essential travel, 3 avoid all travel.
  async advisories() {
    const items = [];
    const errors = [];
    const tries = {
      async 'United Kingdom'() {
        const j = await getJson('https://www.gov.uk/api/content/foreign-travel-advice/cuba');
        const st = j.details?.alert_status || [];
        const rank = st.includes('avoid_all_travel_to_whole_country') ? 3 : st.includes('avoid_all_but_essential_travel_to_whole_country') ? 2 : st.length ? 1 : 0;
        const text = ['No general warning', st.includes('avoid_all_travel_to_parts') ? 'Avoid all travel to parts of the country' : 'Avoid all but essential travel to parts of the country', 'Avoid all but essential travel', 'Avoid all travel'][rank];
        return { rank, text, changed: j.public_updated_at || j.details?.updated_at || null, note: clip(plain(j.details?.change_description || ''), 200), url: 'https://www.gov.uk/foreign-travel-advice/cuba' };
      },
      async Canada() {
        const j = await getJson('https://data.international.gc.ca/travel-voyage/index-alpha-eng.json', { timeout: 30000 });
        const c = j.data?.CU;
        if (!c) throw new Error('no entry for Cuba');
        const rank = Math.max(0, Math.min(3, Number(c['advisory-state']) || 0));
        return { rank, text: c.eng?.['advisory-text'] || ['Take normal security precautions', 'Exercise a high degree of caution', 'Avoid non-essential travel', 'Avoid all travel'][rank], changed: c['date-published']?.asp || null, note: c.eng?.['recent-updates'] || '', url: 'https://travel.gc.ca/destinations/cuba' };
      },
      async Germany() {
        const j = await getJson('https://www.auswaertiges-amt.de/opendata/travelwarning', { timeout: 30000 });
        const c = Object.values(j.response || {}).find((v) => v && v.countryCode === 'CU');
        if (!c) throw new Error('no entry for Cuba');
        const rank = c.warning ? 3 : c.partialWarning ? 2 : c.situationWarning || c.situationPartWarning ? 1 : 0;
        return { rank, text: ['No travel warning', 'Warning about the current situation', 'Travel warning for parts of the country', 'Travel warning for the whole country'][rank], changed: c.lastModified ? new Date(c.lastModified * 1000).toISOString() : null, note: '', url: 'https://www.auswaertiges-amt.de/de/service/laender/kuba-node' };
      },
    };
    for (const [country, read] of Object.entries(tries)) {
      try {
        const r = await read();
        items.push({ country, ...r, changed: r.changed ? new Date(r.changed).toISOString() : null });
      } catch (e) {
        errors.push(`${country}: ${why(e)}`);
      }
    }
    if (!items.length) throw new Error(errors.join('; '));
    return { items, missing: errors };
  },

  // The weekly Fleet and Marine Tracker from USNI News (US Naval Institute): how many Navy ships are
  // deployed and under way, and which ships it names in the waters around Cuba. Only numbers, ship
  // names and the link are kept, not its text.
  async fleet() {
    // The category feed goes back about 30 weeks but can lag by weeks. The search feed has the newest posts.
    const feeds = await Promise.allSettled([
      getText('https://news.usni.org/?s=fleet+and+marine+tracker&feed=rss2', { timeout: 40000 }),
      getText('https://news.usni.org/category/fleet-tracker/feed', { timeout: 40000 }),
    ]);
    if (feeds.every((f) => f.status === 'rejected')) throw feeds[0].reason;
    const xml = feeds.map((f) => (f.status === 'fulfilled' ? f.value : '')).join('\n');
    const NEAR = /Caribbean|Western Atlantic|Gulf of (America|Mexico)|Cuba|Guant|Mayport|Florida|Key West|Puerto Rico|Venezuela|Panama|Haiti|Bahamas|Jamaica|Dominican/i;
    const posts = [];
    for (const item of xml.match(/<item>[\s\S]*?<\/item>/g) || []) {
      const title = plain(tag(item, 'title'));
      if (!/Fleet and Marine Tracker/i.test(title)) continue;
      const date = Date.parse(tag(item, 'pubDate'));
      const body = item.match(/<content:encoded>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/content:encoded>/)?.[1] || '';
      // The summary table: "286 (USS 228, USNS 58)", "100 (...)", "61 (...)".
      const cells = (body.match(/<table[\s\S]*?<\/table>/i)?.[0].match(/<td[\s\S]*?<\/td>/gi) || []).map(plain);
      const lead = (i) => { const n = parseInt(cells[i], 10); return Number.isFinite(n) ? n : null; };
      // Text is cut at each main heading, which names a sea or a port. Smaller headings stay inside their region.
      const parts = body.split(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
      const ships = new Map();
      const regions = [];
      for (let i = 1; i < parts.length; i += 2) {
        const region = plain(parts[i]).replace(/^In (the )?/i, '');
        if (!NEAR.test(region)) continue;
        regions.push(region);
        // Photo captions name ships that are elsewhere, so they are left out.
        const text = plain(parts[i + 1].replace(/<figcaption[\s\S]*?<\/figcaption>/gi, ' ').replace(/<p[^>]*class="[^"]*wp-caption-text[^"]*"[\s\S]*?<\/p>/gi, ' '));
        for (const m of text.matchAll(/\b((?:USS|USNS|USCGC) [A-Z][A-Za-z.'’\- ]{1,40}?) \(((?:T-)?[A-Z]{2,5})[- ](\d{1,4})\)/g)) {
          const hull = `${m[2]}-${m[3]}`;
          if (!ships.has(hull)) ships.set(hull, { name: m[1].trim(), hull, region });
        }
      }
      if (Number.isFinite(date) && !posts.some((q) => q.url === plain(tag(item, 'link')))) posts.push({ date: new Date(date).toISOString(), url: plain(tag(item, 'link')), total: lead(3), deployed: lead(4), underway: lead(5), near: ships.size, regions, ships: [...ships.values()] });
    }
    if (!posts.length) throw new Error('no tracker post in the feed');
    posts.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    // Ship names are kept for the latest post only. Older posts keep their counts, for the chart.
    return { posts: posts.slice(0, 30).map((p, i) => (i ? { date: p.date, url: p.url, total: p.total, deployed: p.deployed, underway: p.underway, near: p.near } : p)) };
  },

  // The State Department's advisory for Cuba, from its feed of all advisories. Level 4 is "do not travel".
  async travel() {
    const feed = parseFeed(await getText('https://travel.state.gov/_res/rss/TAsTWs.xml'));
    const it = feed.find((i) => /^Cuba\b/i.test(i.title) && /Level\s*\d/i.test(i.title));
    if (!it) throw new Error('no Cuba advisory in the feed');
    const text = `${it.title} ${it.summary || ''}`;
    const departure = /ordered (the )?departure/i.test(text) ? 'ordered' : /authorized (the )?departure/i.test(text) ? 'authorized' : null;
    return { level: Number(it.title.match(/Level\s*(\d)/i)[1]), title: it.title, changed: it.ts ? new Date(it.ts).toISOString() : null, url: it.url, departure };
  },
};

const SIGNAL_NAMES = {
  internet: 'Internet connectivity (IODA)',
  markets: 'Prediction markets (Polymarket)',
  travel: 'US travel advisory (State Department)',
  faa: 'Airspace notices (FAA)',
  advisories: 'Travel advisories (United Kingdom, Canada, Germany)',
  fleet: 'Navy ship tracker (USNI News)',
};

// Minutes between readings of each signal. The collector runs more often than these sources change.
const SIGNAL_EVERY = { internet: 15, markets: 4, travel: 60, faa: 9, advisories: 120, fleet: 360 };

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
export const REGION = { s: 15, n: 31, w: -92, e: -68 };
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
      // Aircraft between the map's area and Miami. They are not drawn, but an airliner seen here after
      // it went into Cuba has plainly come back out, even when its return leg was missed on the way.
      const north = new Map();
      for (const [lat, lon] of POINTS) {
        const j = await getJson(p.point(lat, lon));
        for (const a of j.ac || j.aircraft || []) {
          if (a.lat == null) continue;
          if (inBox(a, WATCH)) seen.set(a.hex, a);
          else if (a.lat > WATCH.n && a.lat <= 26.5 && a.lon >= -83.5 && a.lon <= -79.5 && a.flight) north.set(a.hex, { hex: a.hex, flight: a.flight.trim() });
        }
        await new Promise((r) => setTimeout(r, 1200)); // both ask for at most one request a second
      }
      const mil = await getJson(p.mil);
      for (const a of mil.ac || mil.aircraft || []) if (a.lat != null && inBox(a, REGION)) seen.set(a.hex, { ...a, dbFlags: (a.dbFlags || 0) | 1 });
      const ac = [...seen.values()].map((a) => ({
        hex: a.hex, flight: (a.flight || '').trim(), r: a.r || '', t: a.t || '', desc: a.desc || '',
        lat: a.lat, lon: a.lon, alt_baro: a.alt_baro ?? null, gs: a.gs ?? null, track: a.track ?? null,
        squawk: a.squawk || '', dbFlags: a.dbFlags || 0, seen_pos: a.seen_pos ?? 0,
      }));
      return { provider: p.host, ac, north: [...north.values()] };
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
    const { provider, ac, north } = await fetchAircraft();
    return {
      planes: { generatedAt: new Date().toISOString(), provider, ac, north },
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
  return { generatedAt: new Date(now).toISOString(), samples: history, surge: collectSurge(planes), cubaFlights: collectCubaFlights(planes) };
}

// Tankers and transports gather before an operation, and they fly with transponders on. Each run notes
// which military aircraft are in the air between Florida and the southern Caribbean. A day's figure is
// the number of different aircraft of each class seen that day, in Havana time. Days are kept for 45 days.
const SURGE_CLASSES = ['tanker', 'airlift', 'watch'];
function surgeClass(a) {
  const desc = a.desc || '';
  if (roleKind(a.t) === 'tanker' || /\bKC-?\d|tanker|MRTT/i.test(desc)) return 'tanker';
  if (['C17', 'C5M', 'C130', 'C30J', 'A400'].includes(a.t)) return 'airlift';
  if (roleKind(a.t) === 'surveillance') return 'watch';
  return null;
}
function collectSurge(planes) {
  const file = path.join(STATE, 'surge.json');
  const kept = readJson(file, { since: null, days: {} });
  const fresh = planes.generatedAt && Date.parse(planes.generatedAt) > now - 5 * 60000;
  const today = new Date(now - 5 * 3600e3).toISOString().slice(0, 10); // Havana is five hours behind UTC in winter, four in summer
  const current = { tanker: 0, airlift: 0, watch: 0 };
  if (fresh) {
    kept.since ||= new Date(now).toISOString();
    const day = (kept.days[today] ||= { tanker: [], airlift: [], watch: [], runs: 0 });
    day.runs++;
    for (const a of planes.ac) {
      if (!(a.dbFlags & 1) || !inBox(a, REGION)) continue;
      const cls = surgeClass(a);
      if (!cls) continue;
      current[cls]++;
      if (!day[cls].includes(a.hex)) day[cls].push(a.hex);
    }
    for (const d of Object.keys(kept.days)) if (Date.parse(today) - Date.parse(d) > 45 * 864e5) delete kept.days[d];
    fs.writeFileSync(file, JSON.stringify(kept));
  }
  const days = Object.keys(kept.days).sort().map((d) => ({ d, runs: kept.days[d].runs, ...Object.fromEntries(SURGE_CLASSES.map((c) => [c, kept.days[d][c].length])) }));
  return { since: kept.since, today, now: fresh ? current : null, days };
}

// ---------- US airline flights into and out of Cuba ----------
// An attack is unlikely while American airliners and crews are on the ground in Cuba, so a day when
// they stop coming is worth noticing. No free source gives airline routes, so a flight is recognised
// by what it does, under two rules that were checked against the adsb.lol archive of full tracks:
//   1. A US airline aircraft seen below 24,000 ft within 75 nautical miles of a Cuban airport is
//      landing there or has just left. This catches Santa Clara, Holguín and the other airports
//      where receivers can see low aircraft.
//   2. The Havana corridor. Receivers lose Miami to Havana flights about 80 nautical miles north of
//      Havana, still at 18,000 to 28,000 ft. So a flight that stays at or below 28,500 ft, is never
//      seen south of 23.3 degrees north, and comes within 115 nautical miles of Havana is a Havana
//      flight. Flights crossing Cuba on the way elsewhere fly higher and are seen further south.
// Each aircraft is followed from run to run and judged once it has not been seen for 25 minutes.
const US_AIRLINES = { AAL: 'American Airlines', ENY: 'American Airlines', DAL: 'Delta', UAL: 'United', SWA: 'Southwest', JBU: 'JetBlue', GXA: 'Global Crossing', WAL: 'World Atlantic', SWQ: 'iAero' };
const CUBA_AIRPORTS = [['Havana', 22.989, -82.409], ['Varadero', 23.034, -81.435], ['Santa Clara', 22.492, -79.943], ['Cienfuegos', 22.15, -80.414], ['Camagüey', 21.42, -77.848], ['Holguín', 20.785, -76.315], ['Santiago de Cuba', 19.975, -75.836], ['Cayo Coco', 22.461, -78.328]];
const nearestCubaAirport = (lat, lon) => CUBA_AIRPORTS.map(([name, la, lo]) => ({ name, nm: distNm(lat, lon, la, lo) })).sort((x, y) => x.nm - y.nm)[0];

// t: what is remembered of one aircraft's track. Returns { dir, airport, at } or null.
function judgeCubaFlight(t) {
  if (t.lowAlt == null) return null;
  const ap = nearestCubaAirport(t.lowLat, t.lowLon);
  if (t.lowAlt < 24000 && ap.nm <= 75) {
    // Arrivals are first seen high and far and last seen low and near. Departures are the reverse.
    const to = t.lowAt - t.first > t.last - t.lowAt;
    return { dir: to ? 'to' : 'from', airport: ap.name, at: to ? t.last : t.first };
  }
  if (t.hiAlt <= 28500 && t.lowAlt >= 12000 && t.southLat >= 23.3 && t.minLon >= -83.6 && t.maxLon <= -80.0 && t.closest <= 115) {
    const to = Math.abs(t.lat - t.lat0) >= 0.1 ? t.lat < t.lat0 : t.track >= 135 && t.track <= 315;
    // Flights leaving Havana pass nearer Varadero's longitude, so Varadero is only named when it is clearly the closer.
    return { dir: to ? 'to' : 'from', airport: (t.closestVar ?? 9999) < t.closest - 25 ? 'Varadero' : 'Havana', at: to ? t.last : t.first };
  }
  return null;
}

function collectCubaFlights(planes) {
  const file = path.join(STATE, 'cuba-flights.json');
  const kept = readJson(file, { since: null, tracks: {}, flights: [], runs: {} });
  const fresh = planes.generatedAt && Date.parse(planes.generatedAt) > now - 5 * 60000;
  const havanaDay = (t) => new Date(t - 5 * 3600e3).toISOString().slice(0, 10);
  const same = (f, g) => f.dir === g.dir && Math.abs(Date.parse(f.at) - Date.parse(g.at)) < 40 * 60000 && (f.call === g.call || (f.hex && f.hex === g.hex));

  // Readings per hour (UTC), so that a quiet spell is only called quiet when the watch was running through it.
  kept.hours ||= {};
  // Earlier days, read from the adsb.lol archive of full tracks by the same two rules, are merged in once.
  const seed = readJson(path.join(ROOT, 'seed', 'cuba-flights.json'), null);
  if (seed && kept.seed !== seed.version) {
    for (const f of seed.flights) if (!kept.flights.some((g) => same(f, g))) kept.flights.push(f);
    for (const d of seed.days) kept.runs[d] = Math.max(kept.runs[d] || 0, 288); // a day read from the archive is a full day
    for (const d of seed.utcDays || []) for (let hr = 0; hr < 24; hr++) kept.hours[`${d}T${String(hr).padStart(2, '0')}`] = 12;
    kept.seed = seed.version;
    kept.archive = { from: seed.days[0], to: seed.days[seed.days.length - 1] };
  }

  if (fresh) {
    kept.since ||= new Date(now).toISOString();
    kept.runs[havanaDay(now)] = (kept.runs[havanaDay(now)] || 0) + 1;
    const hourKey = new Date(now).toISOString().slice(0, 13);
    kept.hours[hourKey] = (kept.hours[hourKey] || 0) + 1;
    for (const k of Object.keys(kept.hours)) if (now - Date.parse(`${k}:00:00Z`) > 80 * 3600e3) delete kept.hours[k];
    for (const a of planes.ac) {
      const call = a.flight;
      if (!US_AIRLINES[call.slice(0, 3)] || !/^[A-Z]{3}\d/.test(call)) continue;
      const alt = a.alt_baro === 'ground' ? 0 : Number(a.alt_baro);
      if (!Number.isFinite(alt)) continue;
      let t = kept.tracks[call];
      if (!t) t = kept.tracks[call] = { call, hex: a.hex, type: a.t, first: now, n: 0, lat0: a.lat, lowAlt: null, hiAlt: alt, southLat: a.lat, southLon: a.lon, minLon: a.lon, maxLon: a.lon, closest: 9999 };
      t.last = now;
      t.n++;
      t.lat = a.lat;
      t.lon = a.lon;
      t.alt = alt;
      t.track = Number(a.track) || 0;
      t.rate = t.prevAlt != null ? alt - t.prevAlt : 0;
      t.prevAlt = alt;
      t.hiAlt = Math.max(t.hiAlt, alt);
      t.minLon = Math.min(t.minLon, a.lon);
      t.maxLon = Math.max(t.maxLon, a.lon);
      t.closest = Math.min(t.closest, distNm(a.lat, a.lon, 22.989, -82.409));
      t.closestVar = Math.min(t.closestVar ?? 9999, distNm(a.lat, a.lon, 23.034, -81.435));
      if (a.lat < t.southLat) Object.assign(t, { southLat: a.lat, southLon: a.lon });
      if (t.lowAlt == null || alt < t.lowAlt) Object.assign(t, { lowAlt: alt, lowLat: a.lat, lowLon: a.lon, lowAt: now });
    }
    // Any later sighting of an aircraft that went in, here or on the way to Miami, means it has left.
    const inView = new Set([...planes.ac, ...(planes.north || [])].map((a) => a.hex));
    for (const f of kept.flights) {
      if (f.dir === 'to' && f.hex && !f.outAt && now - Date.parse(f.at) < 8 * 3600e3 && now - Date.parse(f.at) > 20 * 60000 && inView.has(f.hex)) f.outAt = new Date(now).toISOString();
    }
    for (const [call, t] of Object.entries(kept.tracks)) {
      if (now - t.last < 25 * 60000) continue;
      const j = judgeCubaFlight(t);
      const f = j && { call: t.call, airline: US_AIRLINES[t.call.slice(0, 3)], type: t.type, hex: t.hex, dir: j.dir, airport: j.airport, at: new Date(j.at).toISOString(), low: t.lowAlt };
      // An aircraft that changes callsign at the turn-round would otherwise be counted twice.
      if (f && !kept.flights.some((g) => same(f, g))) kept.flights.push(f);
      delete kept.tracks[call];
    }
    kept.flights = kept.flights.filter((f) => now - Date.parse(f.at) < 45 * 864e5);
    for (const d of Object.keys(kept.runs)) if (now - Date.parse(d) > 46 * 864e5) delete kept.runs[d];
  }
  if (fresh || seed) fs.writeFileSync(file, JSON.stringify(kept));

  // In the air now and already matching one of the two rules.
  const active = Object.values(kept.tracks).filter((t) => now - t.last < 12 * 60000).map((t) => {
    const j = judgeCubaFlight(t);
    return j ? { call: t.call, airline: US_AIRLINES[t.call.slice(0, 3)], dir: j.dir, airport: j.airport, alt: t.alt } : null;
  }).filter(Boolean);
  const days = Object.keys(kept.runs).sort().map((d) => {
    const of = kept.flights.filter((f) => havanaDay(Date.parse(f.at)) === d);
    const american = (f) => f.airline === 'American Airlines';
    return {
      d, runs: kept.runs[d],
      american: of.filter((f) => f.dir === 'to' && american(f)).length, other: of.filter((f) => f.dir === 'to' && !american(f)).length, out: of.filter((f) => f.dir === 'from').length,
      havana: of.filter((f) => f.dir === 'to' && f.airport === 'Havana' && american(f)).length,
    };
  });
  // On the ground in Cuba now: a flight seen going in within the past three and a half hours whose
  // aircraft has not been seen since, here or on the way to Miami. Aircraft turn round in an hour or two and none stays overnight, so an
  // older arrival with no return seen is a return that was missed, not an aircraft still there.
  const cameOut = (f) => !!f.outAt || kept.flights.some((g) => g.dir === 'from' && g.hex && g.hex === f.hex && Date.parse(g.at) > Date.parse(f.at))
    || Object.values(kept.tracks).some((t) => t.hex && t.hex === f.hex && t.first > Date.parse(f.at) + 15 * 60000);
  const ground = kept.flights.filter((f) => f.dir === 'to' && f.hex && now - Date.parse(f.at) < 3.5 * 3600e3 && !cameOut(f))
    .map((f) => ({ call: f.call, airline: f.airline, airport: f.airport, since: f.at }));
  // The usual timetable, learned from the past week: a Havana flight number seen on most full days,
  // with the middle of the times it passed out of view. Today each one is seen, still due, or missing
  // once it is 90 minutes late.
  const minuteOfDay = (ts) => Math.round(((ts - 5 * 3600e3) % 864e5) / 60000);
  const fullDays = Object.keys(kept.runs).filter((d) => d !== havanaDay(now) && kept.runs[d] >= 200).sort().slice(-7);
  const byCall = new Map();
  for (const f of kept.flights) {
    if (f.dir !== 'to' || f.airport !== 'Havana' || !fullDays.includes(havanaDay(Date.parse(f.at)))) continue;
    if (!byCall.has(f.call)) byCall.set(f.call, { airline: f.airline, days: new Set(), times: [] });
    byCall.get(f.call).days.add(havanaDay(Date.parse(f.at)));
    byCall.get(f.call).times.push(minuteOfDay(Date.parse(f.at)));
  }
  const nowMinute = minuteOfDay(now);
  const schedule = fullDays.length < 3 ? [] : [...byCall].filter(([, v]) => v.days.size >= Math.max(3, Math.ceil(fullDays.length * 0.6))).map(([call, v]) => {
    const times = [...v.times].sort((x, y) => x - y);
    const usual = times[Math.floor(times.length / 2)];
    const seen = kept.flights.find((f) => f.call === call && f.dir === 'to' && havanaDay(Date.parse(f.at)) === havanaDay(now));
    const inAir = active.some((x) => x.call === call);
    // A flight can only be called missing if the watch was running around its usual time.
    const at = Date.parse(`${havanaDay(now)}T05:00:00Z`) + usual * 60000;
    const watched = [at, at + 3600e3].every((x) => (kept.hours[new Date(x).toISOString().slice(0, 13)] || 0) >= 6);
    return { call, airline: v.airline, usual, days: v.days.size, of: fullDays.length, seen: seen ? seen.at : null, status: seen || inAir ? 'seen' : nowMinute <= usual + 90 ? 'due' : watched ? 'missing' : 'unwatched' };
  }).sort((x, y) => x.usual - y.usual);
  // For the page's board: each regular flight's usual return callsign and time out of view, today's
  // return if it has been seen, and on which of the past days the flight appeared.
  const returnOf = (f) => kept.flights.find((g) => g.dir === 'from' && g.hex && g.hex === f.hex && Date.parse(g.at) > Date.parse(f.at) && Date.parse(g.at) - Date.parse(f.at) < 5 * 3600e3) || null;
  const gridDays = [...fullDays, havanaDay(now)];
  for (const row of schedule) {
    const past = kept.flights.filter((f) => f.call === row.call && f.dir === 'to' && f.airport === 'Havana');
    const pairs = past.map((f) => [f, returnOf(f)]).filter(([, g]) => g);
    const stays = pairs.map(([f, g]) => (Date.parse(g.at) - Date.parse(f.at)) / 60000).sort((x, y) => x - y);
    row.stay = stays.length ? Math.round(stays[Math.floor(stays.length / 2)]) : 120;
    const tally = {};
    for (const [, g] of pairs) tally[g.call] = (tally[g.call] || 0) + 1;
    row.ret = Object.entries(tally).sort((x, y) => y[1] - x[1])[0]?.[0] || null;
    const todays = past.find((f) => havanaDay(Date.parse(f.at)) === havanaDay(now));
    const back = todays && returnOf(todays);
    row.out = back ? { call: back.call, at: back.at } : todays?.outAt ? { call: row.ret || '', at: todays.outAt } : null;
    row.week = gridDays.map((d) => past.find((f) => havanaDay(Date.parse(f.at)) === d)?.at || null);
  }
  // How many US airline aircraft are being followed now, and how low the lowest is: proof the watch is running.
  const followed = Object.values(kept.tracks).filter((t) => now - t.last < 10 * 60000);
  const watching = { n: followed.length, lowest: followed.length ? Math.min(...followed.map((t) => t.alt)) : null };
  return {
    since: kept.since, archive: kept.archive || null, today: havanaDay(now), watching, active, ground, schedule, gridDays, days,
    coverage24: Object.entries(kept.hours).filter(([k]) => now - Date.parse(`${k}:00:00Z`) < 24 * 3600e3).reduce((n, [, v]) => n + v, 0),
    flights: kept.flights.filter((f) => now - Date.parse(f.at) < 48 * 3600e3).sort((x, y) => Date.parse(y.at) - Date.parse(x.at)).slice(0, 60).map(({ hex, ...f }) => f),
  };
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
  // The list of aircraft north of the map is for the flight watch only, so it is not published.
  const published = { ...all, news: publishedNews(n.news), history: publishedHistory(history), planes: { ...p.planes, north: undefined } };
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
