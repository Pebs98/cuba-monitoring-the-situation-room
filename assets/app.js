// The watch page: status, indicators, timeline, unverified lane. The rules live in watch.js.
import { $, h, link, getJson, since, havanaTime, num } from './util.js';
import { lineChart, sparkline } from './chart.js';
import { initPlanes } from './planes.js';
import { PLANE_RELAY } from './config.js';
import { assess, LEVELS, TOPIC_NAME, topicsOf } from './watch.js';

const STATE_WORD = { normal: 'Normal', changed: 'Changed', alarm: 'Alarm', unknown: 'No data' };
const VIEWS = [['corroborated', 'Corroborated'], ['all', 'All reports']];
const state = { news: null, signals: null, status: null, history: null, aircraft: null, x: null, brief: null, view: 'corroborated' };
const relay = (PLANE_RELAY || '').replace(/\/$/, '');

// ---------- inputs ----------

// Collector items plus posts from X. Official accounts feed the "Official words" indicator; the rest is unverified.
function allItems() {
  const base = state.news?.items || [];
  const x = state.x;
  if (!x) return base;
  const post = (p, lane) => ({ id: p.url, title: p.text, url: p.url, sourceName: `@${p.handle}`, lane, lang: 'mul', ts: p.ts, summary: '', kind: 'grok', major: true });
  return [...base, ...(x.accounts || []).map((p) => post(p, 'accounts')), ...(x.chatter || []).map((p) => post(p, 'rumor'))];
}

// ---------- status ----------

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
    `Worked out at ${hhmm.format(new Date())} Havana time from headlines collected ${newsAt ? since(newsAt) : 'never'} and ${!air?.ok ? 'no aircraft data' : air.stale ? `an aircraft snapshot ${air.snapMin} min old` : 'live aircraft positions'}. `,
    h('a', { href: 'method.html#rules' }, 'The rules'),
  );
  const mins = newsAt ? (Date.now() - Date.parse(newsAt)) / 60000 : Infinity;
  const stale = $('#stale');
  stale.hidden = mins < 45;
  stale.textContent = !newsAt
    ? 'No headlines have been collected yet, so the status rests on aircraft, connectivity and market data alone.'
    : `The headlines were last collected ${since(newsAt)}. Anything newer is missing, so the status may be out of date.`;
}

function renderBrief() {
  const b = state.brief;
  const box = $('#ai');
  box.hidden = !b?.summary;
  if (!b?.summary) return;
  $('#brief-summary').textContent = b.summary;
  $('#brief-note').textContent = `Summary written by AI ${since(b.written || b.at)}. It plays no part in the status and can misread a headline.`;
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
  if (i.id === 'market' && i.market) {
    const pct = (v) => `${num(v, v < 10 ? 1 : 0)}%`;
    kids.push(
      h('div', { class: 'mkt' },
        i.market.trend?.length > 1 ? sparkline(i.market.trend, { fmt: pct, label: 'Chance of yes over 7 days.' }) : null,
        h('p', { class: 'cap' }, 'Chance of yes over the past 7 days. ', link(i.market.url, 'Open the market')),
      ),
    );
    if (i.others?.length) {
      kids.push(h('h4', {}, 'Related markets'), h('ul', { class: 'others' }, i.others.map((m) => h('li', {}, link(m.url, m.question), h('b', {}, pct(m.prob)), h('span', {}, m.change24 ? `${m.change24 > 0 ? '+' : '−'}${num(Math.abs(m.change24), 1)} pts in 24 h` : 'flat')))));
    }
  }
  if (i.id === 'inside' && i.chart?.length > 1) {
    const box = h('div', { class: 'chart' });
    kids.push(box, h('p', { class: 'cap' }, 'Network routes to Cuba visible worldwide over 7 days, as a share of the usual level. Source: IODA (Internet Outage Detection and Analysis).'));
    queueMicrotask(() => lineChart(box, i.chart, { fmt: (v) => `${Math.round(v)}%`, zero: true, label: 'Internet connectivity in Cuba over 7 days' }));
  }
  if (i.posts?.length) {
    kids.push(h('h4', {}, 'Latest from officials'), h('ul', { class: 'evidence' }, i.posts.map((p) => h('li', {}, link(p.url, p.text), h('span', { class: 'src' }, `${since(p.ts)} · ${p.who}${p.x ? ' on X' : ''}`)))));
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
    const sig = JSON.stringify([i.state, i.line, i.notes, i.evidence, i.posts, i.market?.prob, i.others, i.chart?.length]);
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

function renderUnverified() {
  const now = Date.now();
  const perSource = {};
  // X chatter is already picked for relevance. Other social posts must be about military moves,
  // airspace or conditions inside Cuba: commentary on politics is left out.
  const hard = (i) => topicsOf(i).some((t) => t === 'military' || t === 'airspace' || t === 'inside');
  const posts = allItems()
    .filter((i) => i.lane === 'rumor' && now - Date.parse(i.ts) < 24 * 3600e3)
    .filter((i) => i.kind === 'grok' || hard(i))
    .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts))
    .filter((i) => (perSource[i.sourceName] = (perSource[i.sourceName] || 0) + 1) <= 2)
    .slice(0, 8);
  $('#unv-list').replaceChildren(
    ...posts.map((i) => h('li', {}, link(i.url, i.title), h('span', { class: 'src' }, `${since(i.ts)} · ${i.sourceName}${i.kind === 'grok' ? ' on X' : ''}`))),
  );
  const empty = $('#unv-empty');
  empty.hidden = posts.length > 0;
  empty.textContent = state.news ? 'Nothing relevant in the past day.' : 'Waiting for data.';
}

// ---------- drawing and loading ----------

function draw({ lists = true } = {}) {
  let r;
  try {
    r = assess({ items: allItems(), signals: state.signals, travel: state.signals?.travel, aircraft: state.aircraft, history: state.history?.samples, now: Date.now() });
  } catch (e) {
    console.error(e);
    $('#level').textContent = 'Status unavailable';
    $('#why').textContent = 'The page hit an error reading its data. Reload to try again.';
    return;
  }
  for (const step of [() => renderStatus(r), () => renderIndicators(r), () => lists && renderTimeline(r), () => lists && renderUnverified()]) {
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

// The relay only spends Grok credits when a page asks: X posts at most every two hours, the summary every half hour.
async function loadRelay(path, key, timeout) {
  if (!relay || document.hidden) return;
  try {
    state[key] = await getJson(`${relay}/${path}`, { timeout, cache: 'default' });
  } catch {
    /* the page works without it */
  }
  if (key === 'brief') renderBrief();
  else draw();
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

tickClock();
setInterval(tickClock, 15000);
initPlanes({
  onStats(stats) {
    state.aircraft = stats;
    draw({ lists: false });
  },
});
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
