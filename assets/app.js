// Page logic: clocks, signal tiles, news lanes, signal panels, source health.
import { $, h, link, getJson, ago, since, havanaTime, num } from './util.js';
import { lineChart, sparkline } from './chart.js';
import { initPlanes } from './planes.js';
import { ACCOUNTS, LINKS } from './directory.js';
import { PLANE_RELAY } from './config.js';

const LANES = { independent: 'Independent', state: 'State media', world: 'World press', official: 'Official', accounts: 'X account', rumor: 'Unverified' };
const TAG_LABEL = { military: 'Military', power: 'Power grid', unrest: 'Unrest', internet: 'Internet', migration: 'Migration', sanctions: 'Sanctions', diplomacy: 'Diplomacy', aviation: 'Aviation' };
const WMO = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 80: 'Showers', 81: 'Showers', 82: 'Violent showers', 95: 'Thunderstorm', 96: 'Thunderstorm, hail', 99: 'Thunderstorm, hail' };

const state = { news: null, signals: null, status: null, planes: null, x: null, brief: null, lane: 'all', tag: 'all', q: '', small: false, chatter: 'all' };
const CHATTER = [['all', 'All'], ['grok', 'X'], ['telegram', 'Telegram'], ['bluesky', 'Bluesky'], ['mastodon', 'Mastodon'], ['rss', 'Press']];

// ---------- clocks ----------

const clockFmt = (tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const hav = clockFmt('America/Havana');
const utc = clockFmt('UTC');
const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Havana', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
function tickClock() {
  const now = new Date();
  $('#clock-havana').textContent = hav.format(now);
  $('#clock-utc').textContent = utc.format(now);
  $('#clock-date').textContent = dateFmt.format(now);
}

// ---------- tiles ----------

function tile(id, { value, unit = '', note = '', level = '' }) {
  const el = $(`#tile-${id}`);
  el.dataset.level = level;
  $('.v', el).replaceChildren(String(value), unit ? h('small', {}, unit) : '');
  $('.note', el).textContent = note;
}

function renderPlaneTiles() {
  const p = state.planes;
  if (!p || !p.ok) {
    tile('aircraft', { value: '…', note: 'Waiting for aircraft data' });
    tile('military', { value: '…', note: 'Waiting for aircraft data' });
    return;
  }
  tile('aircraft', {
    value: p.total,
    note: `${p.over} over Cuba or within 12 nautical miles${p.cuban ? `, ${p.cuban} Cuban-registered` : ''}${p.stale ? `. Snapshot ${p.snapMin} min old, not live` : ''}`,
    level: p.emergency ? 'crit' : '',
  });
  const names = p.mil.slice(0, 4).map((m) => (m.type ? `${m.call} (${m.type})` : m.call)).join(', ');
  tile('military', {
    value: p.mil.length,
    note: p.mil.length ? `${names}${p.mil.length > 4 ? ` and ${p.mil.length - 4} more` : ''}` : 'None visible between Florida and Jamaica',
    level: p.mil.some((m) => m.over) ? 'crit' : p.mil.length ? 'warn' : '',
  });
}

function renderNewsTiles() {
  const items = state.news?.items || [];
  const now = Date.now();
  const press = items.filter((i) => i.lane !== 'rumor' && i.lane !== 'accounts');
  const flash6 = items.filter((i) => i.flash && i.lane !== 'rumor' && now - Date.parse(i.ts) < 6 * 3600e3);
  tile('flash', {
    value: state.news ? flash6.length : '…',
    note: state.news ? (flash6.length ? `Newest ${since(flash6[0].ts)}. Keyword matches, not verified` : 'No alert keywords in the past 6 hours') : 'Waiting for the collector',
    level: flash6.length >= 15 ? 'crit' : flash6.length >= 5 ? 'warn' : '',
  });
  const last3 = press.filter((i) => now - Date.parse(i.ts) < 3 * 3600e3).length / 3;
  const base = press.filter((i) => now - Date.parse(i.ts) < 24 * 3600e3).length / 24;
  const ratio = base ? last3 / base : 0;
  tile('pace', {
    value: state.news ? num(last3, 1) : '…',
    unit: state.news ? ' / hour' : '',
    note: state.news ? `Past 3 hours. 24-hour average is ${num(base, 1)} an hour${ratio >= 2 ? ': surging' : ratio >= 1.4 ? ': elevated' : ''}` : 'Waiting for the collector',
    level: ratio >= 2 ? 'crit' : ratio >= 1.4 ? 'warn' : '',
  });
}

function renderSignalTiles() {
  const s = state.signals;
  const net = s?.internet?.series?.find((x) => x.source === 'bgp') || s?.internet?.series?.[0];
  tile('internet', {
    value: net ? net.latestPct : '…',
    unit: net ? '%' : '',
    note: net ? `of the 7-day normal${s.internet.ok ? '' : `. Last reading ${since(s.internet.at)}`}` : s ? 'Connectivity source not answering' : 'Waiting for the collector',
    level: net ? (net.latestPct < 60 ? 'crit' : net.latestPct < 90 ? 'warn' : 'good') : '',
  });
  const top = s?.markets?.items?.[0];
  if (top) tile('market', { value: num(top.prob, top.prob < 10 ? 1 : 0), unit: '%', note: `${top.question}${top.change24 ? ` ${top.change24 > 0 ? '▲' : '▼'} ${num(Math.abs(top.change24), 1)} pts in 24 h` : ''}` });
  else tile('market', { value: '…', note: s ? 'No open Cuba market found' : 'Waiting for the collector' });
}

// ---------- news ----------

// Group headlines that tell the same story, so one event is one line. Newest first in, newest leads.
const STOP = new Set('the a an of to in on for and as at by with from is are its his her after over amid says say new de la el en los las del que y un una por con se su al es tras ante sobre para cuba cuban cubans cubano cubana eeuu ee uu us usa united states estados unidos'.split(' '));
const keyWords = (t) => new Set(t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((w) => w.length > 2 && !STOP.has(w)));
function stories(items) {
  const out = [];
  for (const it of items) {
    const w = keyWords(it.title);
    const hit = out.find((c) => {
      let same = 0;
      for (const x of w) if (c.w.has(x)) same++;
      return same >= 2 && same / Math.min(w.size, c.w.size) >= 0.6;
    });
    if (hit) hit.more.push(it);
    else out.push({ lead: it, w, more: [] });
  }
  return out;
}

// Collector items plus X posts from the relay, newest first.
function allItems() {
  const base = state.news?.items || [];
  const x = state.x;
  if (!x || (!x.accounts?.length && !x.chatter?.length)) return base;
  const post = (p, lane) => ({ id: p.url, title: p.text, url: p.url, sourceName: `@${p.handle}`, lane, lang: 'mul', ts: p.ts, summary: '', tags: [], flash: false, kind: 'grok', major: true });
  return [...base, ...(x.accounts || []).map((p) => post(p, 'accounts')), ...(x.chatter || []).map((p) => post(p, 'rumor'))].sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
}

function itemNode(it, { showLane = true, more = [] } = {}) {
  const others = [...new Set(more.map((m) => m.sourceName))].filter((n) => n !== it.sourceName);
  return h('li', { class: `item lane-${it.lane}${it.flash ? ' is-flash' : ''}` },
    h('time', { datetime: it.ts, title: havanaTime(it.ts) }, ago(it.ts)),
    h('div', {},
      link(it.url, it.title, 'headline'),
      it.summary && it.lane !== 'rumor' ? h('p', {}, it.summary) : null,
      h('div', { class: 'meta' },
        h('span', { class: 'src' }, it.sourceName),
        showLane ? h('span', { class: `lane lane-${it.lane}` }, LANES[it.lane]) : null,
        it.lang === 'es' ? h('span', { class: 'lang', title: 'In Spanish' }, 'ES') : null,
        it.tags.slice(0, 2).map((t) => h('span', { class: 'tag' }, TAG_LABEL[t] || t)),
        others.length ? h('span', { class: 'also' }, `Also reported by ${others.slice(0, 4).join(', ')}${others.length > 4 ? ` and ${others.length - 4} more` : ''}`) : null,
      ),
    ),
  );
}

function renderWire() {
  const items = allItems();
  const q = state.q.trim().toLowerCase();
  const list = items.filter(
    (i) =>
      i.lane !== 'rumor' &&
      i.lane !== 'accounts' &&
      (state.small || i.major !== false) &&
      (state.lane === 'all' || i.lane === state.lane) &&
      (state.tag === 'all' || i.tags.includes(state.tag)) &&
      (!q || `${i.title} ${i.summary} ${i.sourceName}`.toLowerCase().includes(q)),
  );
  $('#wire-list').replaceChildren(...list.slice(0, 150).map((i) => itemNode(i)));
  $('#wire-empty').hidden = list.length > 0;
  $('#wire-empty').textContent = state.news ? 'Nothing matches these filters.' : 'Waiting for the first collector run.';
  $('#wire-count').textContent = state.news ? `${list.length} item${list.length === 1 ? '' : 's'} from the past 72 hours` : '';

  const now = Date.now();
  const flash = stories(items.filter((i) => i.flash && i.lane !== 'rumor' && now - Date.parse(i.ts) < 12 * 3600e3)).slice(0, 14);
  $('#flash-list').replaceChildren(...flash.map((c) => itemNode(c.lead, { more: c.more })));
  $('#flash-empty').hidden = flash.length > 0;
  $('#flash-empty').textContent = state.news ? 'No item in the past 12 hours matched an alert keyword.' : 'Waiting for the first collector run.';

  // In the mixed view no single source may fill the list: five newest each. Its own tab shows everything.
  const perSource = {};
  const rumors = items
    .filter((i) => i.lane === 'rumor' && (state.chatter === 'all' || i.kind === state.chatter))
    .filter((i) => state.chatter !== 'all' || (perSource[i.source || i.sourceName] = (perSource[i.source || i.sourceName] || 0) + 1) <= 5)
    .slice(0, 80);
  $('#rumor-list').replaceChildren(...rumors.map((i) => itemNode(i, { showLane: false })));
  $('#rumor-empty').hidden = rumors.length > 0;
  $('#rumor-empty').textContent = !state.news
    ? 'Waiting for the first collector run.'
    : state.chatter === 'grok'
      ? state.x?.off || !PLANE_RELAY ? 'X posts are off. They need the relay with a Grok key.' : state.x ? 'Grok found no unconfirmed reports on X at the last check.' : 'Asking the relay for posts from X.'
      : 'Nothing collected from this source yet. Check source health below.';

  const posts = items.filter((i) => i.lane === 'accounts').slice(0, 40);
  $('#x-posts').replaceChildren(...posts.map((i) => itemNode(i, { showLane: false })));
  const x = state.x;
  const extra = x?.spent ? ' The Grok budget set in the relay is used up, so these will not refresh.' : x?.capped ? " Today's refresh limit is reached." : x?.error ? ` The last refresh failed (${x.error}).` : '';
  $('#x-note').textContent = !PLANE_RELAY
    ? 'X offers no free feed, so each account opens on X. Live posts need the relay with a Grok key.'
    : !x
      ? 'Asking the relay for posts from X. This can take a minute.'
      : x.off
        ? `Live posts are off: ${x.off}. Each account opens on X.`
        : posts.length
          ? `Posts about Cuba from ten of the accounts below, found by Grok search ${since(x.fetched || x.at)}. Open a post to confirm its wording. Refreshed at most once every two hours, and only while someone has this page open.${extra}`
          : `No recent posts about Cuba from these accounts at the last check.${extra}`;
}

function setupFilters() {
  const lanes = [['all', 'All'], ['independent', 'Independent'], ['state', 'State media'], ['world', 'World press'], ['official', 'Official']];
  $('#lane-tabs').replaceChildren(
    ...lanes.map(([id, label]) =>
      h('button', { type: 'button', role: 'tab', 'aria-selected': String(id === state.lane), onclick: (e) => {
        state.lane = id;
        for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-selected', String(b === e.currentTarget));
        renderWire();
      } }, label),
    ),
  );
  $('#chatter-tabs').replaceChildren(
    ...CHATTER.map(([id, label]) =>
      h('button', { type: 'button', role: 'tab', 'aria-selected': String(id === state.chatter), onclick: (e) => {
        state.chatter = id;
        for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-selected', String(b === e.currentTarget));
        renderWire();
      } }, label),
    ),
  );
  $('#small-sites').addEventListener('change', (e) => { state.small = e.target.checked; renderWire(); });
  $('#tag-filter').replaceChildren(h('option', { value: 'all' }, 'All topics'), ...Object.entries(TAG_LABEL).map(([id, label]) => h('option', { value: id }, label)));
  $('#tag-filter').addEventListener('change', (e) => { state.tag = e.target.value; renderWire(); });
  $('#wire-search').addEventListener('input', (e) => { state.q = e.target.value; renderWire(); });
}

// ---------- signal panels ----------

function stamped(sig) {
  if (!sig) return 'Waiting for the collector';
  if (!sig.at) return 'Source not answering';
  return sig.ok ? `Updated ${since(sig.at)}` : `Source not answering. Last reading ${since(sig.at)}`;
}

function renderSignals() {
  const s = state.signals || {};

  const bgp = s.internet?.series?.find((x) => x.source === 'bgp');
  const ping = s.internet?.series?.find((x) => x.source === 'ping-slash24');
  const net = bgp || ping;
  $('#net-note').textContent = stamped(s.internet);
  $('#net-what').textContent = !net || net === bgp
    ? 'Network routes to Cuba visible worldwide, as a share of the 7-day median. A sharp drop means the island is going offline.'
    : 'Cuban networks answering probes, as a share of the 7-day median. A sharp drop means the island is going offline.';
  lineChart($('#net-chart'), net?.points, { fmt: (v) => `${Math.round(v)}%`, zero: true, label: 'Internet connectivity in Cuba over 7 days' });

  $('#att-note').textContent = stamped(s.attention);
  lineChart($('#att-chart'), s.attention?.points, { fmt: (v) => `${v.toFixed(2)}%`, zero: true, label: 'Share of world online news mentioning Cuba over 7 days' });

  $('#mkt-note').textContent = stamped(s.markets);
  $('#mkt-list').replaceChildren(
    ...(s.markets?.items || []).slice(0, 6).map((m) => {
      const pct = (v) => `${num(v, v < 10 ? 1 : 0)}%`;
      const c = m.change24;
      const change = c == null ? 'no 24 h figure' : c === 0 ? 'flat in 24 h' : `${c > 0 ? '▲' : '▼'} ${num(Math.abs(c), 1)} pts in 24 h`;
      return h('li', {},
        h('div', { class: 'q' }, link(m.url, m.question)),
        m.trend?.length > 1 ? sparkline(m.trend, { fmt: pct, label: 'Chance of yes over 7 days.' }) : h('span', { class: 'nospark' }, 'No 7-day history'),
        h('div', { class: 'p' }, h('b', {}, pct(m.prob)), h('span', { class: c > 0 ? 'up' : c < 0 ? 'down' : '' }, change)),
        h('div', { class: 'vol' }, `7-day line · $${num(m.volume)} traded`),
      );
    }),
  );
  $('#mkt-empty').hidden = !!s.markets?.items?.length;

  $('#quake-note').textContent = stamped(s.quakes);
  const quakes = s.quakes?.items || [];
  $('#quake-list').replaceChildren(
    ...quakes.slice(0, 6).map((q) =>
      h('li', {}, h('b', { class: q.mag >= 5 ? 'is-crit' : q.mag >= 4 ? 'is-warn' : '' }, `M ${Number(q.mag).toFixed(1)}`), link(q.url, q.place || 'Unnamed location'), h('time', { title: havanaTime(q.ts) }, ago(q.ts))),
    ),
  );
  $('#quake-empty').hidden = quakes.length > 0;
  $('#quake-empty').textContent = s.quakes?.at ? 'No earthquake of magnitude 2.5 or more near Cuba in 14 days.' : 'No data yet.';
  planes?.setQuakes(quakes.filter((q) => Date.now() - Date.parse(q.ts) < 7 * 864e5));

  $('#wx-note').textContent = stamped(s.weather);
  $('#wx-list').replaceChildren(
    ...(s.weather?.places || []).map((p) =>
      h('li', {}, h('span', {}, p.name), h('b', {}, `${Math.round(p.tempC)} °C`), h('span', {}, WMO[p.code] || 'Mixed'), h('span', {}, `wind ${Math.round(p.windKt)} kt, gusts ${Math.round(p.gustKt)}`)),
    ),
  );
  const storms = s.storms?.items || [];
  $('#storm-line').textContent = !s.storms?.at
    ? ''
    : storms.length
      ? `Active Atlantic storms: ${storms.map((x) => `${x.name} (${x.windKt || '?'} kt)`).join(', ')}`
      : 'No active Atlantic tropical storms (National Hurricane Center).';
}

// ---------- source health ----------

function renderHealth() {
  const st = state.status;
  const src = st?.sources || [];
  const ok = src.filter((x) => x.ok).length;
  const on = src.filter((x) => !x.off).length;
  $('#health-summary').textContent = st ? `${ok} of ${on} active sources answered at the last run, ${since(st.generatedAt)}.` : 'Waiting for the first collector run.';
  const groupName = { ...LANES, signal: 'Signal' };
  $('#health-rows').replaceChildren(
    ...src
      .slice()
      .sort((a, b) => Number(a.ok) - Number(b.ok))
      .map((x) =>
        h('tr', {},
          h('td', {}, x.name),
          h('td', {}, groupName[x.group] || x.group),
          h('td', {}, h('span', { class: `pill ${x.ok ? 'is-good' : x.off ? '' : 'is-bad'}` }, x.ok ? 'OK' : x.off ? 'Off' : 'Failed')),
          h('td', { class: 'n' }, x.ok ? x.count : ''),
          h('td', {}, x.ok ? '' : x.off ? x.error : `${x.error}${x.lastOk ? `. Last worked ${since(x.lastOk)}` : '. Has not worked yet'}`),
        ),
      ),
  );

  const feed = $('#feed-status');
  if (!st) {
    feed.className = 'status is-warn';
    feed.textContent = 'Feeds: waiting for the first collector run';
  } else {
    const mins = (Date.now() - Date.parse(st.generatedAt)) / 60000;
    feed.className = `status ${mins > 120 ? 'is-bad' : mins > 35 ? 'is-warn' : 'is-good'}`;
    feed.textContent = `Feeds collected ${since(st.generatedAt)}${mins > 35 ? '. The collector is running late' : ''}`;
  }
}

// ---------- directory ----------

function renderDirectory() {
  $('#accounts').replaceChildren(
    ...ACCOUNTS.map((g) =>
      h('section', {}, h('h3', {}, g.group), h('ul', {}, g.items.map(([handle, who]) => h('li', {}, link(`https://x.com/${handle}`, `@${handle}`), h('span', {}, who))))),
    ),
  );
  $('#links').replaceChildren(...LINKS.map(([label, url, what]) => h('li', {}, link(url, label), h('span', {}, what))));
}

// ---------- data loop ----------

// One panel failing on odd data must not blank the others.
function renderAll() {
  for (const draw of [renderNewsTiles, renderSignalTiles, renderWire, renderSignals, renderHealth]) {
    try {
      draw();
    } catch (e) {
      console.error(e);
    }
  }
}

// The small status file says when the collector last ran. The larger files are fetched only when that changes.
let loadedAt = '';
async function load() {
  const t = Date.now();
  const grab = (name) => getJson(`data/${name}.json?t=${t}`).catch(() => null);
  const status = await grab('status');
  if (status) state.status = status;
  if (status?.generatedAt !== loadedAt || !state.news) {
    const [news, signals] = await Promise.all([grab('news'), grab('signals')]);
    if (news) state.news = news;
    if (signals) state.signals = signals;
    if (news && signals && status) loadedAt = status.generatedAt;
  }
  renderAll();
}

// ---------- situation brief ----------

function renderBrief() {
  const b = state.brief;
  const summary = $('#brief-summary');
  const list = $('#brief-events');
  const empty = $('#brief-empty');
  const note = $('#brief-note');
  if (!PLANE_RELAY || !b || !b.summary) {
    summary.textContent = !PLANE_RELAY
      ? 'The brief needs the relay with a Grok key.'
      : !b
        ? 'Writing the brief from the latest headlines. This takes a few seconds.'
        : b.off
          ? `The brief is off: ${b.off}.`
          : b.error
            ? `The brief could not be written (${b.error}). It will try again shortly.`
            : 'No brief yet. It is written when someone opens this page.';
    list.replaceChildren();
    empty.hidden = true;
    note.textContent = '';
    return;
  }
  summary.textContent = b.summary;
  list.replaceChildren(
    ...(b.events || []).map((e) =>
      h('li', {},
        link(e.url, e.text),
        h('div', { class: 'meta' }, h('time', { datetime: e.ts, title: havanaTime(e.ts) }, since(e.ts)), ` · ${e.official ? 'Official source. ' : ''}Reported by ${e.outlets.slice(0, 4).join(', ')}${e.outlets.length > 4 ? ` and ${e.outlets.length - 4} more` : ''}`),
        // The headline as published, so the AI's sentence can be checked against it at a glance.
        e.headline ? h('div', { class: 'meta orig' }, `Headline: ${e.headline}`) : null,
      ),
    ),
  );
  empty.hidden = (b.events || []).length > 0;
  empty.textContent = 'No event in the past two days was carried by three separate outlets or an official source.';
  const stale = b.newsAt && Date.now() - b.newsAt > 2 * 3600e3;
  note.textContent = `Written ${since(b.written || b.at)}${b.newsAt ? ` from headlines collected ${since(b.newsAt)}` : ''}${stale ? '. The collector is running late, so this may be out of date' : ''}${b.spent ? '. The Grok budget set in the relay is used up' : b.capped ? ". Today's refresh limit is reached" : b.error ? '. The last refresh failed' : ''}`;
}

// Like X posts, the brief is only written when a page asks, and kept for half an hour.
async function loadBrief() {
  if (!PLANE_RELAY || document.hidden) return;
  try {
    state.brief = await getJson(`${PLANE_RELAY.replace(/\/$/, '')}/brief`, { timeout: 90000, cache: 'default' });
  } catch {
    state.brief = state.brief || { off: 'the relay did not answer', summary: '', events: [] };
  }
  renderBrief();
}

// X posts: the relay only spends Grok credits when a page asks, and at most once every two hours.
async function loadX() {
  if (!PLANE_RELAY || document.hidden) return;
  try {
    state.x = await getJson(`${PLANE_RELAY.replace(/\/$/, '')}/x`, { timeout: 170000, cache: 'default' });
  } catch {
    state.x = state.x || { off: 'the relay did not answer', accounts: [], chatter: [] };
  }
  renderWire();
}

let planes = null;
tickClock();
setInterval(tickClock, 1000);
setupFilters();
renderDirectory();
renderPlaneTiles();
planes = initPlanes({
  onStats(stats) {
    state.planes = stats;
    renderPlaneTiles();
  },
});
renderBrief();
load();
loadBrief();
loadX();
setInterval(loadBrief, 10 * 60000);
setInterval(loadX, 10 * 60000);
setInterval(renderBrief, 60000);
setInterval(() => !document.hidden && load(), 60000);
setInterval(() => { renderNewsTiles(); renderHealth(); }, 30000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  load();
  if (!state.brief?.summary) loadBrief();
  if (!state.x) loadX();
});
