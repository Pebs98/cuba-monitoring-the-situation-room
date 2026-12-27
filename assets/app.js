// The watch page: posts from X as headlines, market charts, timeline, indicators, and the map behind it all.
// The rules for the status and indicators live in watch.js.
import { $, h, link, getJson, since, havanaTime, num, refill } from './util.js';
import { PHONE } from './phone.js';
import { lineChart, sparkline, barChart } from './chart.js';
import { initPlanes } from './planes.js';
import { PLANE_RELAY } from './config.js';
import { assess, chartedMarkets, cubaFlightsReading, faaReading, fleetNear, LEVELS, tankerSurge, TOPIC_NAME } from './watch.js';
import { AIRCRAFT, shipInfo, shipArticles } from './arsenal.js';
import { SITES, SITE_KINDS } from './sites.js';
import { PHOTOS } from './photos.js';
import { ES, LOCALE, EN_MARK, tr, trf, trv, asWritten, inEnglish } from './i18n.js';

// On the Spanish page, text that a source wrote in English stays in English and gets this small mark.
const enMark = (on) => (ES && on ? h('span', { class: 'enmark' }, EN_MARK) : null);

const STATE_WORD = { normal: tr('Normal'), changed: tr('Changed'), alarm: tr('Alarm'), unknown: tr('No data') };
const VIEWS = [['corroborated', tr('Corroborated')], ['all', tr('All reports')]];
const OUTLETS = [
  { handle: 'FoxNews', name: 'Fox News', mark: 'FOX NEWS', cls: 'fox' },
  { handle: 'nytimes', name: 'The New York Times', mark: 'NYT', cls: 'nyt' },
  { handle: 'CNN', name: 'CNN', mark: 'CNN', cls: 'cnn' },
];
const PHONE_EVENTS = 8; // timeline rows shown on a phone before the button that shows the rest
const LANG = { es: 'Spanish', pt: 'Portuguese', fr: 'French', it: 'Italian', de: 'German', ru: 'Russian', zh: 'Chinese' };
const state = { news: null, signals: null, history: null, aircraft: null, x: null, brief: null, view: 'corroborated', allEvents: false, range: 'w', ships: [], milGroups: new Map() };
const relay = (PLANE_RELAY || '').replace(/\/$/, '');
let planes = null;

// ---------- inputs ----------

// Collector items plus posts from X. Official accounts feed the "Official words" indicator.
// The same list is handed out until one of its inputs is replaced, which lets assess() reuse its stories.
let itemsFrom = [];
let items = [];
function allItems() {
  const from = [state.news, state.brief, state.x];
  if (from.some((v, i) => v !== itemsFrom[i])) {
    itemsFrom = from;
    items = buildItems();
  }
  return items;
}
function buildItems() {
  // Headlines the relay has translated are shown, grouped and judged in English. The original stays on the item.
  const english = new Map(state.brief?.titles || []);
  const base = (state.news?.items || []).map((i) => (english.has(i.title) ? { ...i, title: english.get(i.title), orig: i.title, lang: 'en' } : i));
  const x = state.x;
  if (!x) return base;
  // lang is the language of the title. orig is the post as written, kept when that was in Spanish.
  const post = (p) => ({ title: p.text_en || p.text, url: p.url, sourceName: `@${p.handle}`, lane: 'accounts', ts: p.ts, lang: p.text_en ? 'en' : p.lang, orig: p.text_en && p.lang === 'es' ? p.text : undefined });
  return [...base, ...(x.officials || x.accounts || []).map(post)];
}

// ---------- status line ----------

const hhmm = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', hour: '2-digit', minute: '2-digit', hour12: false });
const dayName = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', weekday: 'long', day: 'numeric', month: 'long' });

// The top of the page: where things stand on a four-step scale, and the concrete reasons.
const SHORT = { posture: tr('Military'), airspace: tr('Airspace'), official: tr('Officials'), diplomacy: tr('Diplomacy'), inside: tr('Inside Cuba'), market: tr('Markets') };
const REASON_ORDER = ['posture', 'airspace', 'market', 'diplomacy', 'official', 'inside'];

function reasonFor(i) {
  if (i.id === 'market' && i.market) {
    const c = i.market.change24;
    return { text: trf('bettorsPut', `Bettors put a US strike at ${num(i.market.prob, i.market.prob < 10 ? 1 : 0)}%${c ? `, ${c > 0 ? 'up' : 'down'} ${num(Math.abs(c), 1)} points in a day` : ''}`, num(i.market.prob, i.market.prob < 10 ? 1 : 0), c), url: i.market.url };
  }
  const e = i.evidence?.[0];
  if (e) return { text: e.title, url: e.url, when: e.ts, en: e.en };
  return { text: i.line, url: null };
}

function renderStatus(r) {
  const n = LEVELS.findIndex((l) => l.id === r.level);
  $('#status').dataset.level = r.level;
  $('#level').textContent = LEVELS[n].name;
  refill($('#meter'), ...LEVELS.map((l, k) => h('li', { class: k <= n ? 'on' : '', 'aria-current': k === n ? 'step' : null }, h('span', {}, l.name))));

  const active = r.indicators
    .filter((i) => i.state === 'alarm' || i.state === 'changed')
    .sort((a, b) => Number(b.state === 'alarm') - Number(a.state === 'alarm') || REASON_ORDER.indexOf(a.id) - REASON_ORDER.indexOf(b.id));
  const under = r.underway?.[0];
  const rows = [
    ...(under ? [h('li', { class: 'is-alarm' }, h('span', { class: 'cat' }, tr('Reported')), link(under.url, [under.title, enMark(under.en)]), h('span', { class: 'when' }, since(under.ts)))] : []),
    ...active.slice(0, under ? 2 : 3).map((i) => {
      const x = reasonFor(i);
      return h('li', { class: `is-${i.state}` }, h('span', { class: 'cat' }, SHORT[i.id]), x.url ? link(x.url, [x.text, enMark(x.en)]) : h('span', {}, x.text), x.when ? h('span', { class: 'when' }, since(x.when)) : null);
    }),
  ];
  refill($('#why-list'), ...(rows.length ? rows : [h('li', {}, h('span', {}, tr('None of the six indicators has moved from normal.')))]));

  const newsAt = state.news?.generatedAt;
  const more = active.length - (under ? 2 : 3);
  refill(
    $('#asof'),
    more > 0 ? h('a', { href: '#indicators' }, trf('moreChanged', `${more} more indicator${more === 1 ? '' : 's'} changed`, more)) : h('a', { href: '#indicators' }, tr('All six indicators')),
    trf('newsChecked', ` · news checked ${newsAt ? since(newsAt) : 'never'} · `, newsAt ? since(newsAt) : null),
    h('a', { href: 'method.html#rules' }, tr('how the level is set')),
  );
  const mins = newsAt ? (Date.now() - Date.parse(newsAt)) / 60000 : Infinity;
  const stale = $('#stale');
  stale.hidden = mins < 45;
  stale.textContent = !newsAt
    ? tr('No headlines have been collected yet, so the level rests on aircraft, connectivity and market data alone.')
    : trf('headlinesStale', `The headlines were last collected ${since(newsAt)}. Anything newer is missing, so the timeline and level may be out of date.`, since(newsAt));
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
  // The English translation is shown, with the original a click away. In Spanish, a post written in
  // Spanish is shown as written instead, and whatever is shown in English is marked.
  const translated = !!p.text_en && !(ES && p.lang === 'es');
  const english = translated || p.lang === 'en';
  const stats = [p.reposts != null && trf('reposts', `${compact(p.reposts)} reposts`, p.reposts), p.likes != null && trf('likes', `${compact(p.likes)} likes`, p.likes), p.views != null && trf('views', `${compact(p.views)} views`, p.views)].filter(Boolean);
  return h('article', { class: `tweet glass${big ? ' is-big' : ''}` },
    h('header', {},
      avatar(p.handle, p.name, outlet),
      h('div', { class: 'who' }, h('b', {}, outlet ? outlet.name : p.name || p.handle), h('span', {}, `@${p.handle}`)),
      h('a', { class: 'xlink', href: p.url, target: '_blank', rel: 'noopener noreferrer', title: tr('Open this post on X') }, h('span', { 'aria-hidden': 'true' }, '𝕏'), h('span', { class: 'sr' }, tr('Open this post on X'))),
    ),
    h('p', { class: 'text', lang: ES && english ? 'en' : null }, translated ? p.text_en : p.text),
    translated
      ? h('details', { class: 'orig' }, h('summary', {}, trf('translatedFrom', `Translated from ${LANG[p.lang] || 'the original language'} by AI. Show original`, p.lang)), h('p', { lang: p.lang }, p.text))
      : null,
    h('footer', {}, h('time', { datetime: p.ts, title: havanaTime(p.ts) }, since(p.ts)), ES && english ? [' · ', enMark(true)] : null, stats.length ? ` · ${stats.join(' · ')}` : ''),
  );
}

function renderX() {
  const x = state.x;
  const note = $('#x-note');
  if (!relay) {
    note.textContent = tr('needs the relay with a Grok key.');
    return;
  }
  if (!x) return;
  const outlets = x.outlets || [];
  const officials = x.officials || x.accounts || [];
  const viral = x.viral || [];
  const extra = x.spent ? tr(' The search budget is used up, so these will not refresh.') : x.capped ? tr(" Today's refresh limit is reached.") : x.error ? tr(' The last refresh failed, so these are older.') : '';
  note.textContent = x.off
    ? trf('xOff', `off: ${x.off}.`, trv(x.off))
    : x.fetched || x.at
      ? trf('xUpdated', `updated ${since(x.fetched || x.at)}.${extra}`, since(x.fetched || x.at), extra)
      : tr('no posts fetched yet.');

  // Three news outlets that have posted: the three named ones first, then whichever others posted most recently.
  const latest = new Map();
  for (const p of [...outlets].sort((x1, x2) => Date.parse(x2.ts) - Date.parse(x1.ts))) if (!latest.has(p.handle.toLowerCase())) latest.set(p.handle.toLowerCase(), p);
  const named = OUTLETS.filter((o) => latest.has(o.handle.toLowerCase())).map((o) => ({ p: latest.get(o.handle.toLowerCase()), o }));
  const others = [...latest.values()].filter((p) => !OUTLETS.some((o) => o.handle.toLowerCase() === p.handle.toLowerCase())).map((p) => ({ p, o: null }));
  const shown = [...named, ...others].slice(0, 3);
  $('#x-outlets').replaceChildren(
    ...(shown.length
      ? shown.map(({ p, o }) => h('div', { class: 'outlet' }, tweet(p, { outlet: o, big: true })))
      : [h('p', { class: 'sub glass' }, x.off ? tr('Posts are off.') : tr('No post on this from the large news outlets in the past 24 hours.'))]),
  );
  $('#h-viral').hidden = !viral.length;
  $('#x-viral').replaceChildren(...viral.slice(0, 6).map((p) => tweet(p)));
  $('#h-off').hidden = !officials.length;
  $('#x-officials').replaceChildren(...officials.slice(0, 6).map((p) => tweet(p)));

  // Ships go to the map and to the list beside it.
  const ships = planes?.setShips(mergeShips(x.ships || [])) || [];
  state.ships = ships;
  $('#ship-list').replaceChildren(
    ...ships.map((s) => {
      const info = shipInfo(s.name, s.type);
      return forceCard({
        key: `ship:${s.name}`,
        cls: 'is-ship',
        figure: shipPhoto(s, info),
        name: trf('shipName', s.name, s.name),
        kind: info ? tr(info.cls) : s.type ? trv(s.type) : tr('type not identified'),
        brief: [info ? numbers(info.troops, info.missiles, 'launch cells') : h('span', { class: 'dim' }, tr('Not counted')), trf('shipReported', ` · ${s.reports.length > 1 ? `${s.reports.length} reports, latest` : 'reported'} ${since(s.ts)}`, s.reports.length, since(s.ts))],
        more: [
          info ? h('p', { class: 'can' }, tr(info.can)) : h('p', { class: 'can dim' }, tr('The report does not say what kind of ship this is, so nothing is counted for it.')),
          info ? h('p', { class: 'arms' }, h('span', {}, tr('Weapons ')), tr(info.arms)) : null,
          info?.count ? h('p', { class: 'nums' }, tr(info.count)) : null,
          h('p', { class: 'src' }, s.nodraw ? tr('Not drawn: with no name, this may be a ship already listed.') : s.placed ? (s.area ? trf('drawnAlong', `Drawn as a zone along the ${s.area.replace(' of Cuba', '')}.`, s.area) : trf('drawnWithin', `Drawn within about ${s.loose} nm of where the most precise report puts it.`, s.loose)) : tr('No report names a place, so it is listed in the corner of the map and not drawn at a spot.')),
          ...s.reports.map((r) => h('p', { class: 'seen' }, `“${r.quote}” `, h('span', { class: 'src' }, `${since(r.ts)} · `, r.url ? link(r.url, r.handle ? `@${r.handle}` : tr('source')) : tr('source not linked')))),
        ],
      });
    }),
  );
  if (!ships.length) $('#ship-list').replaceChildren(h('li', { class: 'none' }, x.off ? tr('Ship reports are off.') : tr('No ship position reported in the past 48 hours.')));
}

// ---------- the forces panel: photos, capacity figures, totals ----------

// Several posts often describe the same ship. Reports are merged by ship name into one entry, which
// keeps the most precise position and lists every report. Ships with no name cannot be told apart, so
// they are merged by stated type, and are not drawn while a named ship is, since they are probably it.
// A report names a ship only when it gives a proper name, which for US ships starts with USS, USNS or USCGC.
// "U.S. Navy warship" or "unnamed destroyer" describes a ship without naming it.
const UNNAMED = { test: (name) => !/^(uss|usns|uscgc)\s/i.test(name) };
function mergeShips(list) {
  const precision = (r) => (r.near && r.distance_nm != null && r.bearing ? 3 : r.near && r.distance_nm != null ? 2 : r.near ? 1 : 0);
  const at = (r) => Date.parse(r.ts) || 0;
  const groups = new Map();
  for (const r of list) {
    const key = UNNAMED.test(r.name) ? `unnamed ${(r.type || '').toLowerCase()}` : r.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const anyNamed = list.some((r) => !UNNAMED.test(r.name));
  return [...groups.values()].map((reports) => {
    reports.sort((a, b) => at(b) - at(a));
    const best = [...reports].sort((a, b) => precision(b) - precision(a) || at(b) - at(a))[0];
    return { ...best, ts: reports[0].ts, reports, nodraw: UNNAMED.test(best.name) && anyNamed };
  }).sort((a, b) => Number(UNNAMED.test(a.name)) - Number(UNNAMED.test(b.name)) || at(b) - at(a));
}

// One ship or aircraft type. Closed, it shows the picture, the name and the capacity figures. Opening
// it shows what it can do, its weapons and where the report came from. Open cards stay open when the
// list is redrawn.
const openCards = new Set();
function forceCard({ key, cls, figure, name, kind, brief, more }) {
  const d = h('details', {},
    h('summary', {},
      figure,
      h('div', { class: 'fhead' },
        h('p', { class: 'fname' }, h('b', {}, name), h('span', { class: 'kind' }, kind)),
        h('p', { class: 'nums' }, brief),
      ),
    ),
    h('div', { class: 'fmore' }, more),
  );
  d.open = openCards.has(key);
  d.addEventListener('toggle', () => (d.open ? openCards.add(key) : openCards.delete(key)));
  // The picture links to its article. A click on it should not also open the card.
  figure.addEventListener('click', (e) => e.stopPropagation());
  return h('li', { class: `force ${cls}` }, d);
}

const numbers = (troops, missiles, unit) =>
  h('span', { class: 'figs' },
    troops ? h('b', {}, trf('troops', `${num(troops)} troops`, num(troops))) : null,
    troops && missiles ? ' · ' : null,
    missiles ? h('b', {}, `${num(missiles)} ${tr(unit)}`) : null,
    !troops && !missiles ? h('span', { class: 'dim' }, tr('No troops or missiles')) : null,
  );

// Aircraft get a photo of their type from Wikipedia. A plain outline stands in until it loads, and
// stays if none does.
const OUTLINE = {
  air: 'M2 30h8l6-9h30c10 0 22 3 34 8l-2 3H38l-10 11h-7l5-11H10z',
  ship: 'M3 30h82l-5 8H9zM26 30v-6h8v-5h5v-7h2v7h6v5h14v6zM12 30v-3h8v3z',
  combatant: 'M3 30h82l-5 8H9zM26 30v-6h8v-5h5v-7h2v7h6v5h14v6zM12 30v-3h8v3z',
  carrier: 'M2 25h84l-4 4h-8l-4 10H12L7 29H4zM56 25V15h10v10zM60 15V8h2v7z',
  amphib: 'M4 24h72l8 6-5 9H10l-4-9zM40 24v-9h14v9zM46 15V8h2v7z',
  sub: 'M4 32c2-5 8-6 16-6h46c8 0 14 2 18 6-4 4-10 6-18 6H20c-8 0-14-1-16-6zM38 26v-8h10v8zM42 18v-6h1.500v6z',
  aux: 'M3 28h10v-4h40v4h30l-4 11H8zM58 28V16h14v12zM63 16V9h3v7zM24 24v-8h2v8z',
  base: 'M3 22h20v6h34v-6h26l-3 17H8zM64 22V12h12v10zM69 12V6h2v6zM26 28v-4h28v4z',
};
const photoCache = new Map();
const summary = (title) => {
  if (!photoCache.has(title)) {
    photoCache.set(title, fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  }
  return photoCache.get(title);
};
const wikiImage = (src) => src && /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(src);

function figure(shape) {
  return h('a', { class: 'photo', target: '_blank', rel: 'noopener noreferrer' },
    h('svg', { ns: 'svg', viewBox: '0 0 88 44', 'aria-hidden': 'true' }, h('path', { ns: 'svg', d: OUTLINE[shape] || OUTLINE.ship })),
  );
}
function showPhoto(fig, src, alt, page, title) {
  const img = h('img', { src, alt, loading: 'lazy', referrerpolicy: 'no-referrer' });
  img.addEventListener('load', () => fig.classList.add('has-img'));
  fig.append(img);
  fig.href = page;
  fig.title = title;
}
const wikiPage = (title) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;

function photo(titles, kind) {
  const fig = figure(kind);
  (async () => {
    for (const title of titles) {
      // Most photos are listed in photos.js. Anything else is asked of Wikipedia once.
      if (PHOTOS[title]) return showPhoto(fig, PHOTOS[title], trf('photoOfType', `Photo of a ${title}`, title), wikiPage(title), trf('photoTypeCredit', `${title}. Photo of the type from Wikipedia, not of this particular aircraft. Click for the article and the photo's credit.`, title));
      const j = await summary(title);
      if (wikiImage(j?.thumbnail?.source)) return showPhoto(fig, j.thumbnail.source, trf('photoOfType', `Photo of a ${j.title}`, j.title), j.content_urls?.desktop?.page || wikiPage(title), trf('photoTypeCredit', `${j.title}. Photo of the type from Wikipedia, not of this particular aircraft. Click for the article and the photo's credit.`, j.title));
    }
  })();
  return fig;
}

// A ship gets a photograph only when the report names it and Wikipedia has an article about that very
// ship, in service now. Anything else gets an outline of its class: a photo of some other ship of the
// class, or of an earlier ship with the same name, would mislead.
function shipPhoto(s, info) {
  const fig = figure(info?.shape || 'ship');
  fig.title = info ? trf('outlineOfClass', `Outline of the class: ${info.cls}. No photo of this particular ship.`, tr(info.cls)) : tr('Outline only: the report does not say what kind of ship this is.');
  (async () => {
    for (const title of shipArticles(s.name, s.quote || '')) {
      const j = await summary(title);
      if (!j || j.type !== 'standard') continue; // a list of ships that share the name is not one ship
      const text = `${j.description || ''} ${j.extract || ''}`;
      const first = (j.extract || '').split(/(?<=\.)\s/)[0];
      const isShip = /\b(ship|carrier|destroyer|cruiser|submarine|cutter|vessel|base|dock)\b/i.test(text) && /\b(United States|U\.S\.|US) (Navy|Coast Guard)|Military Sealift Command\b/i.test(text);
      if (!isShip || /\b(was|were)\b/.test(first)) continue; // "was a ...": an earlier ship of the same name
      const src = PHOTOS[title] || j.thumbnail?.source;
      if (!wikiImage(src)) continue;
      return showPhoto(fig, src, trf('photoOf', `Photo of ${j.title}`, j.title), j.content_urls?.desktop?.page || wikiPage(title), trf('photoShipCredit', `${j.title}. Photo from this ship's own Wikipedia article. Click for the article and the photo's credit.`, j.title));
    }
  })();
  return fig;
}

// Military aircraft in view right now, grouped by type, with what that type is for.
let milSig = '';
function renderForces() {
  const mil = (state.aircraft?.list || []).filter((a) => a.cls === 'mil');
  const groups = new Map();
  for (const a of mil) {
    const key = a.type || '?';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(a.call);
  }
  const sig = JSON.stringify([...groups]);
  if (sig === milSig) return;
  milSig = sig;
  state.milGroups = groups;
  const rows = [...groups].sort((a, b) => Number(!!AIRCRAFT[b[0]]) - Number(!!AIRCRAFT[a[0]]) || b[1].length - a[1].length);
  $('#mil-list').replaceChildren(
    ...rows.map(([type, calls]) => {
      const info = AIRCRAFT[type];
      const n = calls.length;
      return forceCard({
        key: `air:${type}`,
        cls: 'is-air',
        figure: photo(info ? [info.wiki] : [], 'air'),
        name: info ? trv(info.name) : type === '?' ? tr('Type not broadcast') : trf('typeCode', `Type ${type}`, type),
        kind: trf('inView', `${info ? `${info.role} · ` : ''}${n} in view`, info ? tr(info.role) : '', n),
        brief: [info ? numbers(info.troops * n, info.missiles * n, 'missiles') : h('span', { class: 'dim' }, tr('Not counted'))],
        more: [
          info ? h('p', { class: 'can' }, tr(info.can)) : h('p', { class: 'can dim' }, tr('No description for this type yet, so nothing is counted for it.')),
          info ? h('p', { class: 'arms' }, h('span', {}, tr('Weapons ')), tr(info.arms)) : null,
          info && (info.troops || info.missiles) ? h('p', { class: 'nums' }, trf('upToEach', `Up to ${info.troops ? `${info.troops} troops` : `${info.missiles} missiles`} each.`, info.troops, info.missiles)) : null,
          h('span', { class: 'src' }, trf('callsigns', `Callsigns: ${calls.slice(0, 6).join(', ')}${n > 6 ? ` and ${n - 6} more` : ''}`, calls.slice(0, 6).join(', '), n - 6)),
        ],
      });
    }),
  );
  if (!rows.length) $('#mil-list').replaceChildren(h('li', { class: 'none' }, state.aircraft?.ok ? tr('No military aircraft visible between Florida and Jamaica right now.') : tr('Waiting for aircraft data.')));
}


// ---------- prediction markets: one large chart, two small ----------

const RANGES = [['d', tr('24 hours'), 'hours'], ['w', tr('7 days'), 'days'], ['m', tr('30 days'), 'days'], ['all', tr('All'), 'months']];
const shortDate = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', day: 'numeric', month: 'short', year: 'numeric' });
const dayMonth = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', day: 'numeric', month: 'short' });
const pct = (v) => `${num(v, v < 10 ? 1 : 0)}%`;

function daysLeft(ends) {
  const d = Math.ceil((Date.parse(ends) - Date.now()) / 864e5);
  return d <= 0 ? tr('closes today') : d === 1 ? tr('closes tomorrow') : trf('daysLeft', `${d} days left`, d);
}

function marketChart(m, big, marks) {
  const c = m.change24;
  const [key, , span] = RANGES.find((r) => r[0] === state.range);
  const series = m.hist?.[key];
  const box = h('div', { class: 'chart' });
  // Markets close at midnight US Eastern time, so the last full day is the day before the stated end.
  const lastDay = m.ends ? shortDate.format(new Date(Date.parse(m.ends) - 6 * 3600e3)) : '';
  const node = h('article', { class: `market${big ? ' is-big' : ''}` },
    h('header', {},
      h('h3', {}, link(m.url, [m.question, enMark(true)])),
      h('p', { class: 'now' }, h('b', {}, pct(m.prob)), h('span', {}, c == null ? tr('no 24 h figure') : c === 0 ? tr('flat in 24 h') : trf('ptsIn24h', `${c > 0 ? '▲' : '▼'} ${num(Math.abs(c), 1)} pts in 24 h`, c > 0 ? '▲' : '▼', num(Math.abs(c), 1)))),
    ),
    box,
    h('p', { class: 'cap' },
      m.ends ? h('b', {}, `${daysLeft(m.ends)}. `) : null,
      m.ends ? trf('closesOn', `Closes ${lastDay}. `, lastDay) : '',
      trf('tradedDay', `$${num(m.volume24 || 0)} traded in the past day, $${num(m.volume)} in all.`, num(m.volume24 || 0), num(m.volume)),
    ),
    big && m.rules ? h('p', { class: 'cap rules' }, h('b', {}, tr('What counts as yes: ')), ES ? [enMark(true), ' '] : null, m.rules) : null,
  );
  if (series?.length > 1) queueMicrotask(() => lineChart(box, series, { fmt: pct, zero: false, height: big ? 240 : 130, span, marks: big ? marks : [], label: trf('chanceOfYes', `${m.question} Chance of yes`, m.question) }));
  else box.replaceWith(h('p', { class: 'cap' }, tr('No price history for this range.')));
  return node;
}

let marketsSig = '';
function renderMarkets(r) {
  const mk = state.signals?.markets || {};
  const pickd = chartedMarkets(mk.items || []);

  // Up to five timeline events inside the chart's range, the most widely carried first, numbered by time.
  const lead = pickd[0];
  const series = lead?.hist?.[state.range] || [];
  // Marks are drawn on the day and week views only: on longer views they would all sit on the last few pixels.
  const from = ['d', 'w'].includes(state.range) ? series[0]?.[0] || Infinity : Infinity;
  const marks = (r?.stories || [])
    .filter((st) => (st.confirmed || st.outlets.length >= 2) && st.first >= from)
    .sort((x, y) => y.outlets.length - x.outlets.length)
    .slice(0, 5)
    .sort((x, y) => x.first - y.first)
    .map((st, i) => ({ t: st.first, n: i + 1, title: asWritten(st.lead), url: st.lead.url, en: inEnglish(st.lead) }));

  const sig = JSON.stringify([state.range, pickd.map((m) => [m.question, m.prob, m.change24, m.hist?.[state.range]?.at(-1)]), marks.map((x) => [x.t, x.title]), mk.ladders, mk.bigTrades]);
  if (sig === marketsSig) return;
  marketsSig = sig;
  $('#mk-empty').hidden = pickd.length > 0;
  $('#mk-big').replaceChildren(
    ...pickd.slice(0, 1).map((m) => marketChart(m, true, marks)),
    ...(marks.length
      ? [h('div', { class: 'marks' },
          h('p', { class: 'cap' }, tr('Numbered marks on the chart: when each event was first reported.')),
          h('ol', {}, marks.map((x) => h('li', {}, h('time', {}, `${dayMonth.format(new Date(x.t))}, ${hhmm.format(new Date(x.t))}`), link(x.url, [x.title, enMark(x.en)])))),
        )]
      : []),
  );
  $('#mk-small').replaceChildren(...pickd.slice(1, 3).map((m) => marketChart(m, false, [])));

  // The same question asked with several deadlines: when bettors expect it, not only whether.
  $('#mk-ladders').replaceChildren(
    ...(mk.ladders?.length ? [h('h3', { class: 'xh' }, tr('Odds by deadline'))] : []),
    ...(mk.ladders || []).map((l) =>
      h('article', { class: 'ladder' },
        h('h4', {}, link(l.url, [l.title, enMark(true)])),
        h('ul', {}, l.steps.map((st) => h('li', {}, h('span', { class: 'by' }, trf('byDate', `by ${shortDate.format(new Date(Date.parse(st.ends) - 6 * 3600e3))}`, shortDate.format(new Date(Date.parse(st.ends) - 6 * 3600e3)))), h('span', { class: 'bar' }, h('i', { style: `width:${Math.max(1, st.prob)}%` })), h('b', {}, pct(st.prob))))),
      ),
    ),
  );

  const trades = mk.bigTrades || [];
  $('#mk-trades').replaceChildren(
    h('h3', { class: 'xh' }, tr('Largest bets')),
    trades.length
      ? h('ul', {}, trades.slice(0, 6).map((b) => h('li', {}, h('b', {}, `$${num(b.cash)}`), h('span', {}, h('em', { class: b.outcome === 'Yes' ? 'yes' : 'no' }, trf('betSide', `${b.side} ${b.outcome}`, b.side, b.outcome)), trf('atPrice', ` at ${num(b.price, 1)}¢ · `, num(b.price, 1)), link(b.url, [b.question, enMark(true)])), h('span', { class: 'when' }, since(b.ts)))))
      : h('p', { class: 'cap' }, tr('No single trade of $1,000 or more seen yet.')),
    h('p', { class: 'cap' }, tr('Largest single trades of the past day that the collector has seen, on the three markets charted above. A share pays $1 if its side wins, so buying No at 80¢ is a bet that it will not happen. A large bet shows conviction, not knowledge.')),
  );
}

// ---------- warning signs: one small tile each, opening to its detail ----------

const CAUSE = { special: tr('Special operations'), space: tr('Space launch'), vip: tr('VIP travel'), other: tr('Reason not routine'), volume: tr('traffic volume'), weather: tr('weather'), routine: tr('staffing or equipment') };
const TFR_KIND = { vip: tr('VIP travel'), security: tr('Security'), special: tr('Special'), hazards: tr('Hazard'), 'uas public gathering': tr('Drone ban at an event') };
const SURGE_SERIES = [{ key: 'tanker', name: tr('Tankers'), color: '#338ced' }, { key: 'airlift', name: tr('Transports'), color: '#00a888' }, { key: 'watch', name: tr('Surveillance'), color: '#9887ef' }];
const FLIGHT_SERIES = [{ key: 'havana', name: tr('American Airlines to Havana'), color: '#338ced' }, { key: 'american', name: tr('American Airlines elsewhere in Cuba'), color: '#00a888' }, { key: 'other', name: tr('Other US airlines'), color: '#9887ef' }];
const RANKS = [tr('No warning'), tr('Take care'), tr('Avoid non-essential travel'), tr('Avoid all travel')];
const clock = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const cap = (text) => h('p', { class: 'cap' }, text);
const stale = (sig) => (sig && !sig.ok && sig.at ? h('p', { class: 'cap warn' }, trf('staleReading', `Could not be read just now. Showing the reading of ${clock.format(new Date(sig.at))}.`, clock.format(new Date(sig.at)))) : null);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Each returns { id, label, state, big, sub, detail: [nodes], after() } for one tile.
function signAirspace(f, now) {
  const t = { id: 'air', label: tr('Airspace notices'), state: 'unknown', big: tr('Not read yet'), sub: '', detail: [] };
  if (!f?.parts) return t;
  const r = faaReading(f, now);
  const special = (f.advisories || []).filter((x) => x.cause === 'special');
  t.state = r.prohibition ? 'alarm' : r.special.length || r.cuba.length ? 'changed' : 'normal';
  t.big = r.cuba.length ? tr('A US security notice names Cuba') : special.length ? trf('reroutesSpecial', `${plural(special.length, 'flight reroute')} for "special operations"`, special.length) : tr('Nothing unusual in force');
  const ends = special.map((x) => x.ends).filter(Boolean).sort().pop();
  const lastEnd = (f.advisories || []).map((x) => x.ends).filter(Boolean).sort().pop();
  t.sub = special.length
    ? trf('aroundMiami', `Around Miami, from the FAA (Federal Aviation Administration).${ends ? ` In force until ${hhmm.format(new Date(ends))} Havana time.` : ''}`, ends ? hhmm.format(new Date(ends)) : null)
    : tr('Flight routes and restrictions between Florida and Cuba, from the FAA (Federal Aviation Administration).');
  const quiet = ['volume', 'weather', 'routine'].filter((c) => f.counts?.[c]).map((c) => trf('countFor', `${f.counts[c]} for ${CAUSE[c]}`, f.counts[c], CAUSE[c]));
  t.detail = [
    stale(f),
    h('h4', {}, tr('Changed flight routes')),
    f.parts.advisories !== true ? cap(tr('Route advisories could not be read.')) : f.advisories.length
      ? [
          lastEnd ? cap(trf('inForceUntil', `${f.advisories.length === 1 ? 'In force' : 'All in force'} until ${clock.format(new Date(lastEnd))} Havana time${f.advisories.some((x) => x.extension) ? `, with a ${f.advisories.find((x) => x.extension).extension} chance of being extended` : ''}.`, f.advisories.length, clock.format(new Date(lastEnd)), f.advisories.find((x) => x.extension)?.extension)) : null,
          h('ul', { class: 'rows tight' }, f.advisories.map((x) => {
            // The reason is in the heading, so the sentence that repeats it is dropped from each row.
            const extra = x.cause === 'special' ? x.why.replace(/(this (route |playbook )?is |route )?(issued|implemented) due to special operations\.?/gi, '').replace(/due to special operations/gi, '').replace(/\s+([.,])/g, '$1').trim() : x.why;
            return h('li', {},
              x.cause === 'special' ? h('span', { class: 'sw', style: 'background:var(--changed)' }) : h('span', { class: 'tagc' }, CAUSE[x.cause]),
              h('div', {}, link(x.url, x.name), extra ? h('span', { class: 'cap' }, ` ${extra}`) : null, enMark(true)),
              h('span', { class: 'when' }, x.ends && x.ends !== lastEnd ? trf('untilTime', `until ${hhmm.format(new Date(x.ends))}`, hhmm.format(new Date(x.ends))) : ''),
            );
          })),
        ]
      : cap(tr('No route advisory in force gives a reason other than volume, weather or staffing.')),
    quiet.length ? cap(trf('alsoRoutine', `Also in force and routine: ${quiet.join(', ')}.`, quiet.join(', '))) : null,
    cap(tr('Orange marks a route changed for "special operations". The FAA does not say what those are, and rocket launches and presidential travel restrict the same airspace. Names in capitals are navigation points.')),
    h('h4', {}, tr('US security notices to airlines')),
    f.parts.kicz !== true ? cap(tr('The list of notices could not be read.')) : f.kicz.cuba.length
      ? h('ul', { class: 'rows stack' }, f.kicz.cuba.map((k) => h('li', {}, h('span', { class: 'tagc is-special' }, tr('Names Cuba')), h('div', {}, link(k.url, [k.title, enMark(true)]), k.firstSeen ? h('p', { class: 'when' }, trf('newSince', `New ${since(k.firstSeen)}.`, since(k.firstSeen))) : null))))
      : cap(trf('noneNamesCuba', `None names Cuba, out of ${f.kicz.total} in force worldwide.${f.kicz.nearby.length ? ` Nearest: ${f.kicz.nearby.map((k) => k.title.replace(/^KICZ NOTAM\s*/i, '').replace(/\s*-?\s*Security\s*-?\s*United States of America\s*/i, ' ').replace(/\s+/g, ' ').trim()).slice(0, 2).join('; ')}.` : ''}`, f.kicz.total, f.kicz.nearby.map((k) => k.title.replace(/^KICZ NOTAM\s*/i, '').replace(/\s*-?\s*Security\s*-?\s*United States of America\s*/i, ' ').replace(/\s+/g, ' ').trim()).slice(0, 2).join('; '))),
    h('h4', {}, tr('Flight restrictions in Florida and Puerto Rico')),
    f.parts.tfrs !== true ? cap(tr('The list of restrictions could not be read.')) : f.tfrs.length
      ? h('ul', { class: 'rows tight' }, f.tfrs.slice(0, 7).map((x) => h('li', {}, h('span', { class: 'tagc' }, TFR_KIND[x.type] || x.type), h('div', {}, link(x.url, x.where.split(',').slice(0, 2).join(',').replace(/\b([A-Z])([A-Z]{2,})\b/g, (m, c1, c2) => c1 + c2.toLowerCase()).replace(/\bFL\b/, 'Florida').replace(/\bPR\b/, 'Puerto Rico'))), h('span', { class: 'when' }, x.created ? trf('sinceDate', `since ${dayMonth.format(new Date(`${x.created}T12:00:00Z`))}`, dayMonth.format(new Date(`${x.created}T12:00:00Z`))) : ''))))
      : cap(tr('None in force.')),
  ];
  return t;
}

function signFlights(cf, now) {
  const t = { id: 'flights', label: tr('American Airlines to Havana'), state: 'unknown', big: tr('Counting has just started'), sub: tr('American Airlines and other US airlines, into and out of Havana and other Cuban airports.'), detail: [] };
  const r = cubaFlightsReading(cf, now);
  if (!r) return t;
  const inbound = r.inAir.filter((x) => x.dir === 'to');
  const toHavana = inbound.find((x) => x.airport === 'Havana') || inbound[0];
  t.state = r.stopped || r.missing.length >= 2 ? 'changed' : r.last || inbound.length ? 'normal' : 'counting';
  const ground = cf.ground || [];
  const where = [...new Set(ground.map((g) => g.airport))];
  t.big = ground.length
    ? trf('onGroundNow', `${plural(ground.length, 'US airliner')} on the ground in ${where.length === 1 ? where[0] : 'Cuba'} now`, ground.length, where.length === 1 ? where[0] : 'Cuba')
    : toHavana
    ? trf('headingTo', `${toHavana.call} is heading to ${toHavana.airport} now`, toHavana.call, toHavana.airport)
    : r.lastHavana ? trf('lastToHavana', `Last flight to Havana: ${r.lastHavana.call}, ${since(r.lastHavana.at)}`, r.lastHavana.call, since(r.lastHavana.at))
      : r.last ? trf('lastFlightInTile', `Last US airline flight in: ${r.last.call} to ${r.last.airport}, ${since(r.last.at)}`, r.last.call, r.last.airport, since(r.last.at)) : trf('noneSinceCounting', `None since counting began at ${hhmm.format(new Date(cf.since))} on ${dayMonth.format(new Date(cf.since))}`, hhmm.format(new Date(cf.since)), dayMonth.format(new Date(cf.since)));
  const w = cf.watching;
  const unwatched = (cf.schedule || []).some((x) => x.status === 'unwatched');
  t.sub = [
    ground.length ? `${ground.map((g) => trf('atSince', `${g.call} at ${g.airport} since ${hhmm.format(new Date(g.since))}`, g.call, g.airport, hhmm.format(new Date(g.since)))).join(', ')}.` : tr('None on the ground in Cuba now, as far as the data shows.'),
    r.missing.length ? trf('missingToday', `Missing today: ${r.missing.map((x) => x.call).join(', ')}.`, r.missing.map((x) => x.call).join(', ')) : '',
    r.usualHavana != null ? trf('todayOfUsual', `Today: ${r.today.havana || 0} of the usual ${r.usualHavana} to Havana so far${unwatched ? ', but the watch only began partway through today' : ''}.`, r.today.havana || 0, r.usualHavana, unwatched) : trf('todaySoFar', `Today: ${r.today.havana || 0} to Havana so far.`, r.today.havana || 0),
  ].filter(Boolean).join(' ');
  const box = h('div', { class: 'chart' });
  const days = cf.days.map((d) => ({ d: d.d, havana: d.havana || 0, american: d.american - (d.havana || 0), other: d.other }));
  const range = cf.archive ? `${dayMonth.format(new Date(`${cf.archive.from}T12:00:00Z`))} to ${dayMonth.format(new Date(`${cf.archive.to}T12:00:00Z`))}` : '';
  t.detail = [
    cap(tr('An attack is unlikely while American airliners and their crews are on the ground in Cuba. American Airlines flies Miami to Havana about six times a day. If those flights stop coming, that is worth noticing.')),
    h('h4', {}, tr('On the ground in Cuba now')),
    ground.length
      ? h('ul', { class: 'rows tight' }, ground.map((g) => h('li', {}, h('span', { class: 'sw', style: 'background:#338ced' }), h('div', {}, `${g.call} · ${g.airline} · ${trv(g.airport)}`), h('span', { class: 'when' }, trf('inSince', `in since ${hhmm.format(new Date(g.since))}`, hhmm.format(new Date(g.since)))))))
      : cap(tr('No US airline aircraft, as far as the data shows.')),
    cap(tr('Nothing is seen on the ground itself. An aircraft counts as on the ground from when it passes out of view heading in until the same aircraft is seen coming back out, for up to five hours. They normally turn round in one to two hours, and none stays overnight.')),
    h('h4', {}, tr("Today's regular flights to Havana")),
    (cf.schedule || []).length
      ? h('ul', { class: 'rows tight' }, cf.schedule.map((x) => h('li', {},
          h('span', { class: `tagc${x.status === 'missing' ? ' is-special' : ''}` }, { seen: tr('Seen'), missing: tr('Missing'), due: tr('Due'), unwatched: tr('Not watched') }[x.status]),
          h('div', {}, `${x.call} · ${x.airline}`),
          h('span', { class: 'when' }, x.seen ? trf('passedAt', `passed at ${hhmm.format(new Date(x.seen))}`, hhmm.format(new Date(x.seen))) : trf('usuallyAt', `usually ${String(Math.floor(x.usual / 60)).padStart(2, '0')}:${String(x.usual % 60).padStart(2, '0')}`, `${String(Math.floor(x.usual / 60)).padStart(2, '0')}:${String(x.usual % 60).padStart(2, '0')}`)),
        )))
      : cap(tr('A timetable needs three full days of counting.')),
    (cf.schedule || []).length ? cap(tr('The timetable is learned from the past week: a flight number seen heading to Havana on most days, with its usual time in Havana time. A flight counts as missing once it is 90 minutes late. "Not watched" means this site was not yet counting at that hour. Two missing in a day sets Airspace to Changed.')) : null,
    h('h4', {}, tr('Flights seen in the past two days')),
    cf.flights.length
      ? h('ul', { class: 'rows tight' }, cf.flights.slice(0, 16).map((x) => h('li', {}, h('span', { class: 'tagc' }, x.dir === 'to' ? tr('In') : tr('Out')), h('div', {}, trf('flightRow', `${x.call} · ${x.airline} · ${x.dir === 'to' ? 'to' : 'from'} ${x.airport}`, x.call, x.airline, x.dir, x.airport)), h('span', { class: 'when' }, clock.format(new Date(x.at))))))
      : cap(tr('None yet. A flight is listed about half an hour after it passes out of view.')),
    h('h4', {}, tr('US airline flights into Cuba, by day')),
    box,
    h('ul', { class: 'legend' }, FLIGHT_SERIES.map((sr) => h('li', {}, h('span', { class: 'sw', style: `background:${sr.color}` }), sr.name))),
    cap(trf('flightsHow', `${range ? `Days from ${range} were read from the adsb.lol archive of aircraft tracks. ` : ''}This site has counted for itself since ${clock.format(new Date(cf.since))} Havana time. Airline routes are not published for free, so a flight is recognised by its path: receivers lose Havana flights about 80 nautical miles north of the city, so times are when a flight passed out of view or came back into it, about 20 minutes from landing or take-off. A day's count can be off by one or two.`, cf.archive ? [dayMonth.format(new Date(`${cf.archive.from}T12:00:00Z`)), dayMonth.format(new Date(`${cf.archive.to}T12:00:00Z`))] : null, clock.format(new Date(cf.since)))),
  ];
  t.after = () => barChart(box, days, FLIGHT_SERIES, { height: 120, slots: 21, unit: tr('flights in'), label: tr('US airline flights into Cuba per day') });
  return t;
}

function signTankers(surge) {
  const t = { id: 'tank', label: tr('Tankers and transports'), state: 'unknown', big: tr('Counting has just started'), sub: tr('US military refuelling and cargo aircraft between Florida and the Caribbean.'), detail: [] };
  if (!surge?.days?.length) return t;
  const r = tankerSurge(surge);
  const today = surge.days.find((d) => d.d === surge.today) || { tanker: 0, airlift: 0, watch: 0 };
  t.state = r?.high ? 'changed' : 'normal';
  t.big = trf('tankersTile', `${plural(today.tanker, 'tanker')}, ${plural(today.airlift, 'transport')} today`, today.tanker, today.airlift);
  const full = surge.days.filter((d) => d.d !== surge.today && d.runs >= 100).length;
  t.sub = r?.usual != null ? trf('usualTankers', `Usual: ${r.usual} tankers a day.${r.high ? ' That is a surge.' : ''}`, r.usual, r.high) : tr('US military refuelling and cargo aircraft between Florida and the Caribbean. No usual level yet.');
  const box = h('div', { class: 'chart' });
  t.detail = [
    cap(tr('Refuelling tankers and transports gather before an operation, and they fly with transponders on. Each figure is the number of different aircraft seen in a day, Havana time.')),
    box,
    h('ul', { class: 'legend' }, SURGE_SERIES.map((sr) => h('li', {}, h('span', { class: 'sw', style: `background:${sr.color}` }), sr.name))),
    cap(trf('countedSince', `Counted since ${clock.format(new Date(surge.since))} Havana time. ${full < 7 ? `A usual level needs a week of full days: ${full} so far. Until then, 10 or more tankers in a day counts as a surge.` : 'Three times the usual number of tankers, and at least 6, counts as a surge.'} Aircraft flying with transponders off are not seen.`, clock.format(new Date(surge.since)), full)),
  ];
  t.after = () => barChart(box, surge.days, SURGE_SERIES, { height: 130, label: tr('Military tankers, transports and surveillance aircraft seen per day') });
  return t;
}

function signAdvice(sg) {
  const us = sg.travel?.level ? [{ country: 'United States', rank: sg.travel.level - 1, text: trf('levelOf4', `Level ${sg.travel.level} of 4${sg.travel.departure ? `, embassy departure ${sg.travel.departure}` : ''}`, sg.travel.level, sg.travel.departure), ours: true, changed: sg.travel.changed, url: sg.travel.url }] : [];
  const adv = [...us, ...(sg.advisories?.items || [])];
  const t = { id: 'adv', label: tr('Travel advice'), state: 'unknown', big: tr('Not read yet'), sub: '', detail: [] };
  if (!adv.length) return t;
  const top = adv.filter((x) => x.rank === 3);
  t.state = sg.travel?.departure === 'ordered' ? 'alarm' : top.length || sg.travel?.departure ? 'changed' : 'normal';
  t.big = sg.travel?.departure ? trf('embassyDeparture', `US embassy departure ${sg.travel.departure}`, sg.travel.departure) : top.length ? trf('avoidAllTravel', `${top.map((x) => x.country).join(' and ')}: avoid all travel`, top.map((x) => x.country)) : tr('No government says leave');
  t.sub = adv.map((x) => trf('countryRank', `${x.country.replace('United States', 'US').replace('United Kingdom', 'UK')} ${x.rank + 1} of 4`, x.country, x.rank + 1)).join(' · ');
  t.detail = [
    stale(sg.advisories),
    cap(tr('A government that tells its citizens to leave, or pulls embassy staff out, often acts on warnings the public has not seen.')),
    h('ul', { class: 'advice' }, adv.map((x) => h('li', {},
      h('b', {}, link(x.url, trv(x.country))),
      h('span', { class: 'steps', role: 'img', 'aria-label': trf('nOf4', `${x.rank + 1} of 4`, x.rank + 1) }, [0, 1, 2, 3].map((k) => h('i', { class: k <= x.rank ? (x.rank === 3 ? 'on top' : 'on') : '' }))),
      // A government's wording that the dictionary does not know stays as the collector gave it, marked.
      h('span', { class: 'say' }, trv(x.text), enMark(!x.ours && trv(x.text) === x.text)),
      h('span', { class: 'when' }, x.changed ? trf('changedOn', `changed ${(Date.now() - Date.parse(x.changed) > 300 * 864e5 ? shortDate : dayMonth).format(new Date(x.changed))}`, (Date.now() - Date.parse(x.changed) > 300 * 864e5 ? shortDate : dayMonth).format(new Date(x.changed))) : ''),
    ))),
    cap(trf('fourSteps', `Four steps: ${RANKS.join(', ')}. The current advice is mostly about shortages and blackouts. What to watch for is a move to the last step, or an ordered departure of US embassy staff.`, RANKS.join(', '))),
  ];
  return t;
}

function signFleet(fleet, now) {
  const posts = fleet?.posts || [];
  const t = { id: 'fleet', label: tr('Navy ships nearby'), state: 'unknown', big: tr('Not read yet'), sub: '', detail: [] };
  if (!posts.length) return t;
  const p0 = posts[0];
  const near = fleetNear(fleet, now);
  t.state = near?.big.length ? 'changed' : 'normal';
  t.big = near?.big.length ? trf('shipsInRegion', `${near.big.map((x) => x.name).join(', ')} in the ${near.big[0].region}`, near.big.map((x) => x.name).join(', '), near.big[0].region) : trf('shipsNamed', `${plural(p0.near, 'ship')} named in nearby waters`, p0.near);
  t.sub = trf('weeklyTracker', `Weekly tracker of ${dayMonth.format(new Date(p0.date))}${p0.ships?.length ? `: ${p0.ships.map((x) => x.name).slice(0, 3).join(', ')}` : ''}.`, dayMonth.format(new Date(p0.date)), p0.ships?.length ? p0.ships.map((x) => x.name).slice(0, 3).join(', ') : '');
  const box = h('div', { class: 'chart' });
  const pts = [...posts].reverse().map((q) => [Date.parse(q.date), q.near]);
  const counted = posts.find((q) => q.deployed != null);
  t.detail = [
    stale(fleet),
    cap(tr('Ships that the weekly Fleet and Marine Tracker of USNI News (US Naval Institute) names in the Caribbean, the western Atlantic and Florida ports.')),
    p0.ships?.length ? h('ul', { class: 'rows tight' }, p0.ships.map((x) => h('li', {}, h('span', { class: 'tagc' }, x.hull), h('div', {}, x.name), h('span', { class: 'when' }, trf('region', x.region, x.region))))) : cap(tr('The latest tracker names no ship in these waters.')),
    h('h4', {}, tr('Ships named nearby, by week')),
    box,
    h('p', { class: 'cap' }, link(p0.url, trf('trackerOf', `Tracker of ${shortDate.format(new Date(p0.date))}`, shortDate.format(new Date(p0.date)))), trf('trackerLists', `. ${counted ? `Navy-wide, ${counted.deployed} ships were deployed on ${dayMonth.format(new Date(counted.date))}. ` : ''}It lists mainly carrier and amphibious groups and no submarines. Ships reported on X are in the map section.`, counted ? counted.deployed : null, counted ? dayMonth.format(new Date(counted.date)) : null)),
  ];
  if (pts.length > 1) t.after = () => lineChart(box, pts, { fmt: (v) => String(Math.round(v)), zero: true, height: 120, span: 'months', label: tr('Ships named in nearby waters, by week') });
  return t;
}

const openSigns = new Set();
const SIGN_STATE = { normal: tr('Normal'), changed: tr('Changed'), alarm: tr('Alarm'), unknown: tr('No reading'), counting: tr('Counting') };
let signsSig = '';
function renderSigns() {
  const sg = state.signals || {};
  const cf = state.history?.cubaFlights;
  const surge = state.history?.surge;
  const sig = JSON.stringify([sg.faa, sg.advisories, sg.fleet, sg.travel, surge, cf]);
  if (sig === signsSig) return;
  signsSig = sig;
  const now = Date.now();
  planes?.setWatched((cf?.active || []).map((x) => x.call));
  const tiles = [signAirspace(sg.faa, now), signFlights(cf, now), signTankers(surge), signAdvice(sg), signFleet(sg.fleet, now)];
  $('#sign-tiles').replaceChildren(
    ...tiles.map((t) => {
      const d = h('details', { class: `sign is-${t.state}`, id: `sign-${t.id}` },
        h('summary', {},
          h('span', { class: 'slabel' }, t.label),
          h('span', { class: `state is-${t.state}` }, SIGN_STATE[t.state]),
          h('b', { class: 'sbig' }, t.big),
          t.sub ? h('span', { class: 'ssub' }, t.sub) : null,
          t.detail.length ? h('span', { class: 'smore' }, tr('Show detail')) : null,
        ),
        h('div', { class: 'sdetail' }, t.detail.flat().filter(Boolean)),
      );
      d.open = openSigns.has(t.id);
      // Charts are drawn when the tile opens, since a closed tile has no width to draw into.
      let drawn = false;
      const paint = () => { if (d.open && !drawn && t.after) { drawn = true; t.after(); } };
      d.addEventListener('toggle', () => { if (d.open) openSigns.add(t.id); else openSigns.delete(t.id); paint(); });
      queueMicrotask(paint);
      return d;
    }),
  );
}

// ---------- indicators ----------

function evidenceList(list) {
  return h('ul', { class: 'evidence' },
    list.map((e) =>
      h('li', {},
        link(e.url, e.title),
        h('span', { class: 'src' }, `${since(e.ts)} · ${e.official ? tr('official source') : trf('outletsList', `${e.outlets.length} outlet${e.outlets.length === 1 ? '' : 's'}: ${e.outlets.slice(0, 4).join(', ')}`, e.outlets.length, e.outlets.slice(0, 4).join(', '))}`, e.en ? [' · ', enMark(true)] : null),
      ),
    ),
  );
}

function indicatorBody(i) {
  const kids = [];
  if (i.notes?.length) kids.push(h('div', { class: 'notes' }, i.notes.map((n) => h('p', {}, n))));
  if (i.id === 'market' && i.market?.hist?.w) kids.push(sparkline(i.market.hist.w, { fmt: (v) => `${num(v, 1)}%`, label: tr('Chance of yes over 7 days.') }));
  if (i.id === 'inside' && i.chart?.length > 1) {
    const box = h('div', { class: 'chart' });
    kids.push(box, h('p', { class: 'cap' }, tr('Network routes to Cuba visible worldwide over 7 days, as a share of the usual level. Source: IODA (Internet Outage Detection and Analysis).')));
    queueMicrotask(() => lineChart(box, i.chart, { fmt: (v) => `${Math.round(v)}%`, zero: true, height: 130, label: tr('Internet connectivity in Cuba over 7 days') }));
  }
  if (i.posts?.length) {
    kids.push(h('h4', {}, tr('Latest from officials')), h('ul', { class: 'evidence' }, i.posts.slice(0, 5).map((p) => h('li', {}, link(p.url, p.text), h('span', { class: 'src' }, `${since(p.ts)} · ${p.who}${p.x ? tr(' on X') : ''}`, p.en ? [' · ', enMark(true)] : null)))));
  }
  if (i.evidence?.length) kids.push(h('h4', {}, tr('Reports behind this reading')), evidenceList(i.evidence));
  if (!kids.length) kids.push(h('p', { class: 'cap' }, tr('Nothing to show.')));
  return kids;
}

// Rows are rebuilt only when their content changes, so an open row does not snap shut every 20 seconds.
const drawn = new Map();
function renderIndicators(r) {
  const list = $('#ind-list');
  for (const i of r.indicators) {
    const sig = JSON.stringify([i.state, i.line, i.notes, i.evidence, i.posts, i.market?.prob, i.chart?.at(-1)]);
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

// The list is rebuilt only when something it shows has changed: it holds clock times, not ages.
let timelineFrom = [];
function renderTimeline(r) {
  const from = [r.stories, JSON.stringify(r.moves), state.view, state.allEvents, PHONE.matches, !state.news];
  if (from.every((v, i) => v === timelineFrom[i])) return;
  timelineFrom = from;
  const shown = r.stories
    .filter((s) => state.view === 'all' || s.confirmed || s.outlets.length >= 2)
    .sort((a, b) => b.first - a.first)
    .slice(0, 70);
  const moves = (r.moves || []).map((m) => ({ move: m, first: m.ts }));
  const every = [...shown, ...moves].sort((a, b) => b.first - a.first);
  // On a phone the list starts short, so the sections below it are not a long swipe away.
  const rows = PHONE.matches && !state.allEvents && every.length > PHONE_EVENTS + 3 ? every.slice(0, PHONE_EVENTS) : every;
  const more = $('#time-more');
  more.hidden = rows.length === every.length;
  more.textContent = trf('showAllEvents', `Show all ${every.length} events`, every.length);
  const nodes = [];
  let day = '';
  for (const s of rows) {
    const d = dayName.format(new Date(s.first));
    if (d !== day) {
      day = d;
      nodes.push(h('h3', { class: 'day' }, d));
    }
    if (s.move) {
      const m = s.move;
      nodes.push(
        h('article', { class: 'ev is-move' },
          h('time', { datetime: new Date(m.ts).toISOString(), title: havanaTime(m.ts) }, hhmm.format(new Date(m.ts))),
          h('div', {},
            link(m.url, trf('oddsMoved', `Odds ${m.delta > 0 ? 'rose' : 'fell'} from ${pct(m.from)} to ${pct(m.to)} within an hour: ${m.question}`, m.delta > 0, pct(m.from), pct(m.to), m.question), 'headline'),
            h('p', { class: 'meta' }, h('span', { class: 'mark' }, tr('Market move')), tr(' · Polymarket · a move in the betting, not a report of an event'), ES ? [' · ', enMark(true)] : null),
          ),
        ),
      );
      continue;
    }
    const weight = s.confirmed ? 'confirmed' : s.outlets.length >= 2 ? 'two' : 'single';
    const who = s.official
      ? trf('officialAnd', `Official source${s.outlets.length > 1 ? ` and ${s.outlets.length - 1} outlets` : ''}`, s.outlets.length - 1)
      : s.outlets.length
        ? trf('outletsAndMore', `${s.outlets.slice(0, 4).join(', ')}${s.outlets.length > 4 ? ` and ${s.outlets.length - 4} more` : ''}`, s.outlets.slice(0, 4).join(', '), s.outlets.length - 4)
        : trf('stateMediaOnly', `Cuban state media only: ${[...new Set(s.items.map((i) => i.sourceName))].slice(0, 3).join(', ')}`, [...new Set(s.items.map((i) => i.sourceName))].slice(0, 3).join(', '));
    nodes.push(
      h('article', { class: `ev is-${weight}` },
        h('time', { datetime: new Date(s.first).toISOString(), title: havanaTime(s.first) }, hhmm.format(new Date(s.first))),
        h('div', {},
          link(s.lead.url, asWritten(s.lead), 'headline'),
          h('p', { class: 'meta' },
            h('span', { class: 'mark' }, weight === 'confirmed' ? (s.official ? tr('Official') : trf('confirmedOutlets', `Confirmed, ${s.outlets.length} outlets`, s.outlets.length)) : weight === 'two' ? tr('Two outlets') : tr('One outlet')),
            ` · ${s.topics.map((k) => TOPIC_NAME[k]).join(', ')} · ${who}`,
            // In Spanish a translated headline is shown in its original, so it needs no note. One in English is marked.
            s.lead.orig && !ES ? h('span', { title: s.lead.orig }, ' · translated by AI') : null,
            inEnglish(s.lead) ? [' · ', enMark(true)] : null,
          ),
        ),
      ),
    );
  }
  $('#time-list').replaceChildren(...nodes);
  const empty = $('#time-empty');
  empty.hidden = shown.length > 0;
  empty.textContent = !state.news
    ? tr('Waiting for headlines.')
    : state.view === 'all'
      ? tr('No report in the past two days bears on the question.')
      : tr('No event in the past two days was carried by two or more outlets. "All reports" shows single-outlet items.');
}

// ---------- drawing and loading ----------

function draw({ lists = true } = {}) {
  let r;
  try {
    r = assess({ items: allItems(), signals: state.signals, travel: state.signals?.travel, aircraft: state.aircraft, history: state.history?.samples, surge: state.history?.surge, cubaFlights: state.history?.cubaFlights, now: Date.now() });
  } catch (e) {
    console.error(e);
    $('#level').textContent = tr('Unavailable');
    $('#why-list').replaceChildren(h('li', {}, h('span', {}, tr('The page hit an error reading its data. Reload to try again.'))));
    return;
  }
  for (const step of [() => renderStatus(r), () => renderIndicators(r), renderForces, () => lists && renderTimeline(r), () => lists && renderMarkets(r), () => lists && renderSigns()]) {
    try {
      step();
    } catch (e) {
      console.error(e);
    }
  }
}

// The small status file says when the collector last ran. The larger files are fetched at once on opening
// the page, and after that only when a newer run than theirs is announced.
let loadedAt = '';
async function load() {
  const t = Date.now();
  const grab = (name) => getJson(`data/${name}.json?t=${t}`).catch(() => null);
  const status = state.news ? await grab('status') : null;
  if (status) planes.expectSnapshot(status.generatedAt);
  if (status ? status.generatedAt !== loadedAt : !state.news) {
    const [news, signals, history] = await Promise.all([grab('news'), grab('signals'), grab('history')]);
    if (news) state.news = news;
    if (signals) state.signals = signals;
    if (history) state.history = history;
    if (news && signals) loadedAt = news.generatedAt; // every file of one run carries the same time
  }
  draw();
}

// The relay only spends Grok credits when a page asks: X posts about once an hour, the brief every half hour.
// The page uses only the headline translations in the brief.
async function loadRelay(path, key, timeout) {
  if (!relay || document.hidden) return;
  try {
    state[key] = await getJson(`${relay}/${path}`, { timeout, cache: 'default' });
  } catch {
    if (key === 'x' && !state.x) $('#x-note').textContent = tr('no posts right now: the relay did not answer.');
  }
  try {
    if (key === 'x') renderX();
    draw(); // translated headlines or official posts may have arrived
  } catch (e) {
    console.error(e);
  }
}

function tickClock() {
  $('#clock-havana').textContent = hhmm.format(new Date());
}

$('#site-list').replaceChildren(
  ...Object.entries(SITE_KINDS).map(([kind, label]) =>
    h('li', {},
      h('h4', {}, h('span', { class: `sk sk-${kind}` }), tr(label)),
      h('ul', {}, SITES.map((x, n) => [x, n]).filter(([x]) => x.kind === kind).map(([x, n]) =>
        h('li', {}, h('button', { type: 'button', onclick: () => { $('#show-sites').checked = true; planes?.focusSite(n); } }, trv(x.n)), h('span', {}, ` ${tr(x.note)}${x.src === 'est' ? tr(' Position approximate.') : ''}`)),
      )),
    ),
  ),
);
$('#show-sites').addEventListener('change', (e) => planes?.showSites(e.target.checked));

// A row of tabs that sets one field of the page's state.
function tabs(row, options, field) {
  row.replaceChildren(
    ...options.map(([id, label]) =>
      h('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': String(id === state[field]),
        onclick: (e) => {
          state[field] = id;
          for (const b of row.children) b.setAttribute('aria-selected', String(b === e.currentTarget));
          draw();
        },
      }, label),
    ),
  );
}
tabs($('#range-tabs'), RANGES, 'range');
tabs($('#view-tabs'), VIEWS, 'view');

$('#time-more').addEventListener('click', () => {
  state.allEvents = true;
  draw();
});
PHONE.addEventListener('change', () => draw());

// The map sits behind the page and cannot be touched there. Once the map section has scrolled up to
// fill most of the screen, the page hands it over: the dimming lifts and the map takes drags and zoom.
// On a phone the map is a box in the page and always takes touches. There, live only means on screen.
let liveQueued = false;
function checkLive() {
  liveQueued = false;
  const r = $(PHONE.matches ? '#map-slot' : '#aircraft').getBoundingClientRect();
  document.body.classList.toggle('map-live', PHONE.matches ? r.top < innerHeight && r.bottom > 0 : r.top < innerHeight * 0.4 && r.bottom > innerHeight * 0.35);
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
