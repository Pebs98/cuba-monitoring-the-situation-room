// The watch page: posts from X as headlines, market charts, timeline, indicators, and the map behind it all.
// The rules for the status and indicators live in watch.js.
import { $, h, link, getJson, since, havanaTime, num } from './util.js';
import { lineChart, sparkline } from './chart.js';
import { initPlanes } from './planes.js';
import { PLANE_RELAY } from './config.js';
import { assess, LEVELS, TOPIC_NAME } from './watch.js';

const STATE_WORD = { normal: 'Normal', changed: 'Changed', alarm: 'Alarm', unknown: 'No data' };
const VIEWS = [['corroborated', 'Corroborated'], ['all', 'All reports']];
const OUTLETS = [
  { handle: 'FoxNews', name: 'Fox News', mark: 'FOX NEWS', cls: 'fox' },
  { handle: 'nytimes', name: 'The New York Times', mark: 'NYT', cls: 'nyt' },
  { handle: 'CNN', name: 'CNN', mark: 'CNN', cls: 'cnn' },
];
const LANG = { es: 'Spanish', pt: 'Portuguese', fr: 'French', it: 'Italian', de: 'German', ru: 'Russian', zh: 'Chinese' };
const state = { news: null, signals: null, status: null, history: null, aircraft: null, x: null, brief: null, view: 'corroborated' };
const relay = (PLANE_RELAY || '').replace(/\/$/, '');
let planes = null;

// ---------- inputs ----------

// Collector items plus posts from X. Official accounts feed the "Official words" indicator.
function allItems() {
  // Headlines the relay has translated are shown, grouped and judged in English. The original stays on the item.
  const tr = new Map(state.brief?.titles || []);
  const base = (state.news?.items || []).map((i) => (tr.has(i.title) ? { ...i, title: tr.get(i.title), orig: i.title, origLang: i.lang, lang: 'en' } : i));
  const x = state.x;
  if (!x) return base;
  const post = (p, lane) => ({ id: p.url, title: p.text_en || p.text, url: p.url, sourceName: `@${p.handle}`, lane, lang: 'mul', ts: p.ts, summary: '', kind: 'grok', major: true });
  return [...base, ...(x.officials || x.accounts || []).map((p) => post(p, 'accounts'))];
}

// ---------- status line ----------

const hhmm = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Havana', hour: '2-digit', minute: '2-digit', hour12: false });
const dayName = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Havana', weekday: 'long', day: 'numeric', month: 'long' });

function renderStatus(r) {
  const level = LEVELS.find((l) => l.id === r.level);
  $('#status').dataset.level = r.level;
  $('#level').textContent = level.name;
  $('#why').textContent = r.why;
  const newsAt = state.news?.generatedAt;
  const air = state.aircraft;
  $('#asof').replaceChildren(
    `Status worked out by fixed rules at ${hhmm.format(new Date())} Havana time, from headlines collected ${newsAt ? since(newsAt) : 'never'} and ${!air?.ok ? 'no aircraft data' : air.stale ? `an aircraft snapshot ${air.snapMin} min old` : 'live aircraft positions'}. `,
    h('a', { href: 'method.html#rules' }, 'The rules'),
  );
  const mins = newsAt ? (Date.now() - Date.parse(newsAt)) / 60000 : Infinity;
  const stale = $('#stale');
  stale.hidden = mins < 45;
  stale.textContent = !newsAt
    ? 'No headlines have been collected yet, so the status rests on aircraft, connectivity and market data alone.'
    : `The headlines were last collected ${since(newsAt)}. Anything newer is missing, so the timeline and status may be out of date.`;
}

function renderBrief() {
  const b = state.brief;
  $('#ai').hidden = !b?.summary;
  if (!b?.summary) return;
  $('#brief-summary').textContent = b.summary;
  $('#brief-note').textContent = `AI summary, ${since(b.written || b.at)}.`;
}

// ---------- posts from X ----------

const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '')}K` : String(n));

// A picture of the account when the avatar service has one, and its initials when it does not.
function avatar(handle, name, outlet) {
  const box = h('span', { class: `avatar${outlet ? ` brand-${outlet.cls}` : ''}`, 'aria-hidden': 'true' }, outlet ? outlet.mark : (name || handle).replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '@');
  const img = h('img', { src: `https://unavatar.io/x/${encodeURIComponent(handle)}?fallback=false`, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
  img.addEventListener('load', () => box.classList.add('has-img'));
  img.addEventListener('error', () => img.remove());
  box.append(img);
  return box;
}

function tweet(p, { outlet = null, big = false } = {}) {
  const translated = !!p.text_en;
  const stats = [p.reposts != null && `${compact(p.reposts)} reposts`, p.likes != null && `${compact(p.likes)} likes`, p.views != null && `${compact(p.views)} views`].filter(Boolean);
  return h('article', { class: `tweet glass${big ? ' is-big' : ''}` },
    h('header', {},
      avatar(p.handle, p.name, outlet),
      h('div', { class: 'who' }, h('b', {}, outlet ? outlet.name : p.name || p.handle), h('span', {}, `@${p.handle}`)),
      h('a', { class: 'xlink', href: p.url, target: '_blank', rel: 'noopener noreferrer', title: 'Open this post on X' }, h('span', { 'aria-hidden': 'true' }, '𝕏'), h('span', { class: 'sr' }, 'Open this post on X')),
    ),
    h('p', { class: 'text' }, translated ? p.text_en : p.text),
    translated
      ? h('details', { class: 'orig' }, h('summary', {}, `Translated from ${LANG[p.lang] || 'the original language'} by AI. Show original`), h('p', { lang: p.lang }, p.text))
      : null,
    h('footer', {}, h('time', { datetime: p.ts, title: havanaTime(p.ts) }, since(p.ts)), stats.length ? ` · ${stats.join(' · ')}` : ''),
  );
}

function renderX() {
  const x = state.x;
  const note = $('#x-note');
  if (!relay) {
    note.textContent = 'needs the relay with a Grok key.';
    return;
  }
  if (!x) return;
  const outlets = x.outlets || [];
  const officials = x.officials || x.accounts || [];
  const viral = x.viral || [];
  const extra = x.spent ? ' The search budget is used up, so these will not refresh.' : x.capped ? " Today's refresh limit is reached." : x.error ? ' The last refresh failed, so these are older.' : '';
  note.textContent = x.off
    ? `off: ${x.off}.`
    : x.fetched || x.at
      ? `updated ${since(x.fetched || x.at)}.${extra}`
      : 'no posts fetched yet.';

  // One column per outlet, with its mark, whether or not it has posted.
  $('#x-outlets').replaceChildren(
    ...OUTLETS.map((o) => {
      const posts = outlets.filter((p) => p.handle.toLowerCase() === o.handle.toLowerCase()).slice(0, 2);
      return h('div', { class: 'outlet' },
        posts.length
          ? posts.map((p, i) => tweet(p, { outlet: o, big: i === 0 }))
          : h('article', { class: 'tweet glass is-empty' }, h('header', {}, avatar(o.handle, o.name, o), h('div', { class: 'who' }, h('b', {}, o.name), h('span', {}, `@${o.handle}`))), h('p', { class: 'text' }, x.off ? 'Posts are off.' : 'No post on this found in the past 24 hours.')),
      );
    }),
  );
  $('#h-viral').hidden = !viral.length;
  $('#x-viral').replaceChildren(...viral.slice(0, 6).map((p) => tweet(p)));
  $('#h-off').hidden = !officials.length;
  $('#x-officials').replaceChildren(...officials.slice(0, 6).map((p) => tweet(p)));

  // Ships go to the map and to the list beside it.
  const ships = planes?.setShips(x.ships || []) || [];
  $('#ship-list').replaceChildren(
    ...ships.map((s) =>
      h('li', {},
        h('b', {}, s.name), s.type ? h('span', { class: 'kind' }, ` ${s.type}`) : null,
        h('p', {}, `“${s.quote}”`),
        h('span', { class: 'src' }, `${since(s.ts)} · `, s.url ? link(s.url, s.handle ? `@${s.handle}` : 'source') : 'source not linked', s.placed ? (s.area ? ` · drawn as a zone along the ${s.area.replace(' of Cuba', '')}` : ` · drawn within about ${s.loose} nm`) : ' · no place named, not drawn'),
      ),
    ),
  );
  if (!ships.length) $('#ship-list').replaceChildren(h('li', { class: 'none' }, x.off ? 'Ship reports are off.' : 'No ship position reported in the past 48 hours.'));
}

// ---------- prediction markets: one large chart, two small ----------

function marketChart(m, big) {
  const pct = (v) => `${num(v, v < 10 ? 1 : 0)}%`;
  const c = m.change24;
  const box = h('div', { class: 'chart' });
  const node = h('article', { class: `market${big ? ' is-big' : ''}` },
    h('header', {},
      h('h3', {}, link(m.url, m.question)),
      h('p', { class: 'now' }, h('b', {}, pct(m.prob)), h('span', { class: c > 0 ? 'up' : c < 0 ? 'down' : '' }, c == null ? 'no 24 h figure' : c === 0 ? 'flat in 24 h' : `${c > 0 ? '▲' : '▼'} ${num(Math.abs(c), 1)} pts in 24 h`)),
    ),
    box,
    h('p', { class: 'cap' }, `$${num(m.volume)} traded`),
  );
  if (m.trend?.length > 1) queueMicrotask(() => lineChart(box, m.trend, { fmt: pct, zero: false, height: big ? 230 : 130, label: `${m.question} Chance of yes over 7 days` }));
  else box.replaceWith(h('p', { class: 'cap' }, 'No 7-day history for this market.'));
  return node;
}

let marketsSig = '';
function renderMarkets() {
  const all = state.signals?.markets?.items || [];
  const relevant = all.filter((m) => /\b(strike|invade|invasion|military|attack|war)\b/i.test(m.question));
  const pickd = [...relevant, ...all.filter((m) => !relevant.includes(m))].slice(0, 3);
  const sig = JSON.stringify(pickd.map((m) => [m.question, m.prob, m.change24, m.trend?.length]));
  if (sig === marketsSig) return;
  marketsSig = sig;
  $('#mk-empty').hidden = pickd.length > 0;
  $('#mk-big').replaceChildren(...pickd.slice(0, 1).map((m) => marketChart(m, true)));
  $('#mk-small').replaceChildren(...pickd.slice(1, 3).map((m) => marketChart(m, false)));
}

// ---------- indicators ----------

function evidenceList(list) {
  return h('ul', { class: 'evidence' },
    list.map((e) =>
      h('li', {},
        link(e.url, e.title),
        h('span', { class: 'src' }, `${since(e.ts)} · ${e.official ? 'official source' : `${e.outlets.length} outlet${e.outlets.length === 1 ? '' : 's'}: ${e.outlets.slice(0, 4).join(', ')}`}`),
      ),
    ),
  );
}

function indicatorBody(i) {
  const kids = [];
  if (i.notes?.length) kids.push(h('div', { class: 'notes' }, i.notes.map((n) => h('p', {}, n))));
  if (i.id === 'market' && i.market?.trend?.length > 1) kids.push(sparkline(i.market.trend, { fmt: (v) => `${num(v, 1)}%`, label: 'Chance of yes over 7 days.' }));
  if (i.id === 'inside' && i.chart?.length > 1) {
    const box = h('div', { class: 'chart' });
    kids.push(box, h('p', { class: 'cap' }, 'Network routes to Cuba visible worldwide over 7 days, as a share of the usual level. Source: IODA (Internet Outage Detection and Analysis).'));
    queueMicrotask(() => lineChart(box, i.chart, { fmt: (v) => `${Math.round(v)}%`, zero: true, height: 130, label: 'Internet connectivity in Cuba over 7 days' }));
  }
  if (i.posts?.length) {
    kids.push(h('h4', {}, 'Latest from officials'), h('ul', { class: 'evidence' }, i.posts.slice(0, 5).map((p) => h('li', {}, link(p.url, p.text), h('span', { class: 'src' }, `${since(p.ts)} · ${p.who}${p.x ? ' on X' : ''}`)))));
  }
  if (i.evidence?.length) kids.push(h('h4', {}, 'Reports behind this reading'), evidenceList(i.evidence));
  if (!kids.length) kids.push(h('p', { class: 'cap' }, 'Nothing to show.'));
  return kids;
}

// Rows are rebuilt only when their content changes, so an open row does not snap shut every 20 seconds.
const drawn = new Map();
function renderIndicators(r) {
  const list = $('#ind-list');
  for (const i of r.indicators) {
    const sig = JSON.stringify([i.state, i.line, i.notes, i.evidence, i.posts, i.market?.prob, i.chart?.length]);
    const old = drawn.get(i.id);
    if (old?.sig === sig) continue;
    const node = h('details', { class: `ind is-${i.state}`, id: `ind-${i.id}` },
      h('summary', {},
        h('span', { class: `state is-${i.state}` }, STATE_WORD[i.state]),
        h('span', { class: 'iname' }, i.name),
        h('span', { class: 'iline' }, i.line),
      ),
      h('div', { class: 'ibody' }, indicatorBody(i)),
    );
    if (old) {
      node.open = old.node.open;
      old.node.replaceWith(node);
    } else {
      list.append(node);
    }
    drawn.set(i.id, { sig, node });
  }
}

// ---------- timeline ----------

function renderTimeline(r) {
  const shown = r.stories
    .filter((s) => state.view === 'all' || s.confirmed || s.outlets.length >= 2)
    .sort((a, b) => b.first - a.first)
    .slice(0, 70);
  const nodes = [];
  let day = '';
  for (const s of shown) {
    const d = dayName.format(new Date(s.first));
    if (d !== day) {
      day = d;
      nodes.push(h('h3', { class: 'day' }, d));
    }
    const weight = s.confirmed ? 'confirmed' : s.outlets.length >= 2 ? 'two' : 'single';
    const who = s.official
      ? `Official source${s.outlets.length > 1 ? ` and ${s.outlets.length - 1} outlets` : ''}`
      : s.outlets.length
        ? `${s.outlets.slice(0, 4).join(', ')}${s.outlets.length > 4 ? ` and ${s.outlets.length - 4} more` : ''}`
        : `Cuban state media only: ${[...new Set(s.items.map((i) => i.sourceName))].slice(0, 3).join(', ')}`;
    nodes.push(
      h('article', { class: `ev is-${weight}` },
        h('time', { datetime: new Date(s.first).toISOString(), title: havanaTime(s.first) }, hhmm.format(new Date(s.first))),
        h('div', {},
          link(s.lead.url, s.lead.title, 'headline'),
          h('p', { class: 'meta' },
            h('span', { class: 'mark' }, weight === 'confirmed' ? (s.official ? 'Official' : `Confirmed, ${s.outlets.length} outlets`) : weight === 'two' ? 'Two outlets' : 'One outlet'),
            ` · ${s.topics.map((t) => TOPIC_NAME[t]).join(', ')} · ${who}`,
            s.lead.orig ? h('span', { title: s.lead.orig }, ' · translated by AI') : null,
          ),
        ),
      ),
    );
  }
  $('#time-list').replaceChildren(...nodes);
  const empty = $('#time-empty');
  empty.hidden = shown.length > 0;
  empty.textContent = !state.news
    ? 'Waiting for headlines.'
    : state.view === 'all'
      ? 'No report in the past two days bears on the question.'
      : 'No event in the past two days was carried by two or more outlets. "All reports" shows single-outlet items.';
}

// ---------- drawing and loading ----------

function draw({ lists = true } = {}) {
  let r;
  try {
    r = assess({ items: allItems(), signals: state.signals, travel: state.signals?.travel, aircraft: state.aircraft, history: state.history?.samples, now: Date.now() });
  } catch (e) {
    console.error(e);
    $('#level').textContent = 'unavailable';
    $('#why').textContent = 'The page hit an error reading its data. Reload to try again.';
    return;
  }
  for (const step of [() => renderStatus(r), () => renderIndicators(r), () => lists && renderTimeline(r), () => lists && renderMarkets()]) {
    try {
      step();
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
    const [news, signals, history] = await Promise.all([grab('news'), grab('signals'), grab('history')]);
    if (news) state.news = news;
    if (signals) state.signals = signals;
    if (history) state.history = history;
    if (news && signals && status) loadedAt = status.generatedAt;
  }
  draw();
}

// The relay only spends Grok credits when a page asks: X posts about once an hour, the summary every half hour.
async function loadRelay(path, key, timeout) {
  if (!relay || document.hidden) return;
  try {
    state[key] = await getJson(`${relay}/${path}`, { timeout, cache: 'default' });
  } catch {
    if (key === 'x' && !state.x) $('#x-note').textContent = 'no posts right now: the relay did not answer.';
  }
  try {
    if (key === 'brief') {
      renderBrief();
      draw(); // translated headlines may have arrived
    } else {
      renderX();
      draw();
    }
  } catch (e) {
    console.error(e);
  }
}

function tickClock() {
  $('#clock-havana').textContent = hhmm.format(new Date());
}

$('#view-tabs').replaceChildren(
  ...VIEWS.map(([id, label]) =>
    h('button', { type: 'button', role: 'tab', 'aria-selected': String(id === state.view), onclick: (e) => {
      state.view = id;
      for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-selected', String(b === e.currentTarget));
      draw();
    } }, label),
  ),
);

// The map sits behind the page and cannot be touched there. Once the map section has scrolled up to
// fill most of the screen, the page hands it over: the dimming lifts and the map takes drags and zoom.
let liveQueued = false;
function checkLive() {
  liveQueued = false;
  const r = $('#aircraft').getBoundingClientRect();
  document.body.classList.toggle('map-live', r.top < innerHeight * 0.4 && r.bottom > innerHeight * 0.35);
}
for (const ev of ['scroll', 'resize']) addEventListener(ev, () => { if (!liveQueued) { liveQueued = true; requestAnimationFrame(checkLive); } }, { passive: true });
checkLive();

tickClock();
setInterval(tickClock, 15000);
planes = initPlanes({
  onStats(stats) {
    state.aircraft = stats;
    draw({ lists: false });
  },
});
renderX();
load();
loadRelay('brief', 'brief', 90000);
loadRelay('x', 'x', 170000);
setInterval(() => !document.hidden && load(), 60000);
setInterval(() => loadRelay('brief', 'brief', 90000), 10 * 60000);
setInterval(() => loadRelay('x', 'x', 170000), 10 * 60000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  load();
  if (!state.brief?.summary) loadRelay('brief', 'brief', 90000);
  if (!state.x) loadRelay('x', 'x', 170000);
});
