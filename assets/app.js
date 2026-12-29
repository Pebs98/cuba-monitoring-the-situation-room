// The watch page: the level, posts from X as headlines, the main market chart, the map behind it all,
// the timeline, the warning signs, the Havana flights and the remaining markets.
// The rules for the level and the warning signs live in watch.js.
import { $, h, link, getJson, since, havanaTime, num, refill } from './util.js';
import { PHONE } from './phone.js';
import { lineChart, barChart } from './chart.js';
import { initPlanes } from './planes.js';
import { PLANE_RELAY } from './config.js';
import { assess, chartedMarkets, cubaFlightsReading, dateOf, faaPlace, fleetNear, flightName, homeBase, LEVELS, pct, tankerSurge, saysAttack } from './watch.js';
import { AIRCRAFT, shipInfo, shipArticles } from './arsenal.js';
import { CONFIRMED_STRIKES, SITES, SITE_KINDS, STRIKE_PLACES } from './sites.js';
import { PHOTOS } from './photos.js';
import { ES, LOCALE, EN_MARK, tr, trf, trv, asWritten, inEnglish } from './i18n.js';

// On the Spanish page, text that a source wrote in English stays in English and gets this small mark.
const enMark = (on) => (ES && on ? h('span', { class: 'enmark' }, EN_MARK) : null);

// How a state reads on the page. 'new' is a reading with no usual day to compare with yet.
const STATE_WORD = { normal: tr('As usual'), changed: tr('Unusual'), alarm: tr('Alarm'), unknown: tr('No reading'), new: tr('Too new to judge') };
const VIEWS = [['corroborated', tr('Two or more outlets')], ['all', tr('Everything')]];
const OUTLETS = [
  { handle: 'FoxNews', name: 'Fox News', mark: 'FOX NEWS', cls: 'fox' },
  { handle: 'nytimes', name: 'The New York Times', mark: 'NYT', cls: 'nyt' },
  { handle: 'CNN', name: 'CNN', mark: 'CNN', cls: 'cnn' },
];
const PHONE_EVENTS = 8; // timeline rows shown on a phone before the button that shows the rest
const LANG = { es: 'Spanish', pt: 'Portuguese', fr: 'French', it: 'Italian', de: 'German', ru: 'Russian', zh: 'Chinese' };
const state = { news: null, signals: null, history: null, aircraft: null, x: null, brief: null, view: 'corroborated', allEvents: false, range: 'w', ships: [] };
const relay = (PLANE_RELAY || '').replace(/\/$/, '');
let planes = null;

// ---------- inputs ----------

// Collector items plus posts from X. Official accounts feed the "Officials" warning sign.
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
  // Government accounts and the other officials' accounts both count as official words.
  const seen = new Set();
  const accounts = [...(x.gov || []), ...(x.officials || x.accounts || [])].filter((p) => !seen.has(p.url) && seen.add(p.url));
  return [...base, ...accounts.map(post)];
}

// ---------- the level ----------

const hhmm = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', hour: '2-digit', minute: '2-digit', hour12: false });
const dayName = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', weekday: 'long', day: 'numeric', month: 'long' });
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// The six warning signs that decide the level, by the name each has on its tile.
const LABEL = { posture: tr('Ships and aircraft'), airspace: tr('Airspace'), official: tr('Officials'), diplomacy: tr('Diplomacy and travel advice'), inside: tr('Inside Cuba'), market: tr('Markets') };
const REASON_ORDER = ['posture', 'airspace', 'market', 'diplomacy', 'official', 'inside'];
// A reading of 'normal' with nothing to compare against yet is shown as too new to judge.
const shownState = (i) => (i.state === 'normal' && i.fresh ? 'new' : i.state);

// The rules read reports in strict groups. The page shows them in looser ones, one line per event, so a
// report is looked up by its address to find the event it belongs to.
let eventOf = new Map();
let eventsFrom = null;
function asEvent(e) {
  const ev = eventOf.get(e.url);
  return ev ? { title: asWritten(ev.lead), url: ev.lead.url, ts: new Date(ev.first).toISOString(), outlets: ev.outlets, official: ev.official, en: inEnglish(ev.lead) } : e;
}
const asEvents = (list) => [...new Map(list.map(asEvent).map((e) => [e.title, e])).values()];

function reasonFor(i) {
  if (i.id === 'market') return { text: i.line.replace(/\.$/, ''), url: i.market?.url };
  const e = i.evidence?.[0] && asEvent(i.evidence[0]);
  if (e) return { text: e.title, url: e.url, when: e.ts, en: e.en };
  return { text: (i.first || i.line).replace(/\.$/, ''), url: null };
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
      return h('li', { class: `is-${i.state}` }, h('span', { class: 'cat' }, LABEL[i.id]), x.url ? link(x.url, [x.text, enMark(x.en)]) : h('span', {}, x.text), x.when ? h('span', { class: 'when' }, since(x.when)) : null);
    }),
  ];
  refill($('#why-list'), ...(rows.length ? rows : [h('li', {}, h('span', {}, tr('None of the six warning signs is unusual.')))]));

  const newsAt = state.news?.generatedAt;
  const more = active.length - (under ? 2 : 3);
  refill(
    $('#asof'),
    more > 0 ? h('a', { href: '#signs' }, trf('moreUnusual', more === 1 ? '1 more warning sign is unusual' : `${more} more warning signs are unusual`, more)) : h('a', { href: '#signs' }, tr('All warning signs')),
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
// A mark for each large outlet, shown when its picture does not load: [letters, background, text colour].
const BRAND = {
  reuters: ['R', '#ff8000', '#fff'], ap: ['AP', '#fff', '#111'], bbcworld: ['BBC', '#fff', '#000'], wsj: ['WSJ', '#fff', '#000'], business: ['B', '#1a1a1a', '#fff'],
  nbcnews: ['NBC', '#20203c', '#fff'], cbsnews: ['CBS', '#fff', '#000'], abc: ['abc', '#111', '#fff'], washingtonpost: ['WP', '#fff', '#000'],
  miamiherald: ['MH', '#0b3d6b', '#fff'], axios: ['AX', '#fff', '#000'], politico: ['P', '#dc0228', '#fff'],
};

// Posts arrive with their links written out in full, which fills a card with tracking codes. The link
// becomes a short chip naming the site, and text that was cut off mid-word ends at the last whole word.
function tidyPost(text) {
  const raw = String(text || '');
  const urls = raw.match(/https?:\/\/\S+/g) || [];
  let body = raw.replace(/https?:\/\/\S*/g, ' ').replace(/\s+/g, ' ').replace(/\s+([.,!?])/g, '$1').trim();
  const cut = raw.length >= 316; // the relay keeps the first 320 characters
  const last = urls[urls.length - 1];
  const cutInLink = cut && last && raw.endsWith(last);
  if (cut && !cutInLink && !/[.!?…"”']$/.test(body)) body = `${body.replace(/\s+\S*$/, '')}…`;
  let link = null;
  if (urls[0]) {
    try {
      const u = new URL(urls[0].replace(/[).,]+$/, ''));
      // A link cut off in its tracking codes still works without them. One cut off before that does not.
      const whole = !(cutInLink && urls[0] === last);
      const href = whole ? u.href : urls[0].includes('?') ? u.origin + u.pathname : null;
      if (href && !/^(x|twitter|t)\.co(m)?$/.test(u.hostname.replace(/^www\./, ''))) link = { host: u.hostname.replace(/^www\./, ''), url: href };
    } catch { /* not a usable link */ }
  }
  return { body, link };
}

function avatar(handle, name, outlet) {
  const brand = !outlet && BRAND[handle.toLowerCase()];
  if (brand) {
    const box = h('span', { class: 'avatar brand-other', 'aria-hidden': 'true', style: `background:${brand[1]};color:${brand[2]}` }, brand[0]);
    const img = h('img', { src: `https://unavatar.io/x/${encodeURIComponent(handle)}?fallback=false`, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
    img.addEventListener('load', () => box.classList.add('has-img'));
    img.addEventListener('error', () => img.remove());
    box.append(img);
    return box;
  }
  const box = h('span', { class: `avatar${outlet ? ` brand-${outlet.cls}` : ''}`, 'aria-hidden': 'true' }, outlet ? outlet.mark : (name || handle).replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '@');
  const img = h('img', { src: `https://unavatar.io/x/${encodeURIComponent(handle)}?fallback=false`, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
  img.addEventListener('load', () => box.classList.add('has-img'));
  img.addEventListener('error', () => img.remove());
  box.append(img);
  return box;
}

function tweet(p, { outlet = null, big = false } = {}) {
  // The English translation is shown, with the original a tap away. In Spanish, a post written in
  // Spanish is shown as written instead, and whatever is shown in English is marked.
  const translated = !!p.text_en && !(ES && p.lang === 'es');
  const english = translated || p.lang === 'en';
  const shown = tidyPost(translated ? p.text_en : p.text);
  return h('article', { class: `tweet glass${big ? ' is-big' : ''}` },
    h('header', {},
      avatar(p.handle, p.name, outlet),
      h('div', { class: 'who' }, h('b', {}, outlet ? outlet.name : p.name || p.handle), h('span', {}, `@${p.handle}`)),
      h('a', { class: 'xlink', href: p.url, target: '_blank', rel: 'noopener noreferrer', title: tr('Open this post on X') }, h('span', { 'aria-hidden': 'true' }, '𝕏'), h('span', { class: 'sr' }, tr('Open this post on X'))),
    ),
    h('p', { class: 'text', lang: ES && english ? 'en' : null }, shown.body),
    shown.link ? h('a', { class: 'tlink', href: shown.link.url, target: '_blank', rel: 'noopener noreferrer' }, shown.link.host) : null,
    translated
      ? h('details', { class: 'orig' }, h('summary', {}, trf('translatedFrom', `Translated from ${LANG[p.lang] || 'the original language'} by AI. Show original`, p.lang)), h('p', { lang: p.lang }, tidyPost(p.text).body))
      : null,
    // Counts come from the search model and can be off, so only the rough reach is shown.
    h('footer', {}, h('time', { datetime: p.ts, title: havanaTime(p.ts) }, since(p.ts)), ES && english ? [' · ', enMark(true)] : null, p.views != null ? trf('views', ` · ${compact(p.views)} views`, p.views) : ''),
  );
}

// The analysts the owner follows most closely, in a row of their own: each one's latest post first,
// newest first, then the next newest posts until there are three cards.
function analystCards(posts) {
  const newest = [...posts].sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
  const seen = new Set();
  const first = newest.filter((p) => !seen.has(p.handle.toLowerCase()) && seen.add(p.handle.toLowerCase()));
  return { accounts: seen.size, cards: [...first, ...newest.filter((p) => !first.includes(p))].slice(0, 3) };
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
  const analysts = analystCards(x.analysts || []);
  $('#h-analyst').hidden = !analysts.cards.length;
  $('#h-analyst').textContent = analysts.accounts > 1 ? tr('Top analysts') : tr('Top analyst');
  $('#x-analyst').replaceChildren(...analysts.cards.map((p) => tweet(p)));
  // Government accounts: the newest post from each first, six cards at most.
  const gov = (x.gov || []).slice().sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
  const govSeen = new Set();
  const govFirst = gov.filter((p) => !govSeen.has(p.handle.toLowerCase()) && govSeen.add(p.handle.toLowerCase()));
  const govCards = [...govFirst, ...gov.filter((p) => !govFirst.includes(p))].slice(0, 6);
  $('#h-gov').hidden = !govCards.length;
  $('#x-gov').replaceChildren(...govCards.map((p) => tweet(p)));
  $('#h-viral').hidden = !viral.length;
  $('#x-viral').replaceChildren(...viral.slice(0, 6).map((p) => tweet(p)));
  const govUrls = new Set((x.gov || []).map((p) => p.url));
  const otherOfficials = officials.filter((p) => !govUrls.has(p.url));
  $('#h-off').hidden = !otherOfficials.length;
  $('#x-officials').replaceChildren(...otherOfficials.slice(0, 6).map((p) => tweet(p)));

  // Ships go to the map and to the list beside it.
  state.ships = planes?.setShips(mergeShips(x.ships || [])) || [];
  renderStrikes();
  shipsSig = '';
  renderShips();
}

// ---------- the forces panel: ships and aircraft, with a picture and what each is for ----------

// Several posts often describe the same ship. Reports are merged by ship name into one entry, which
// keeps the most precise position and lists every report. A report names a ship only when it gives a
// proper name, which for US ships starts with USS, USNS or USCGC. "U.S. Navy warship" or "unnamed
// destroyer" describes a ship without naming it. Ships with no name cannot be told apart. While a
// named ship is reported they are almost certainly that ship, so they get no row of their own and
// their reports are listed under the named ship with the most reports. With no named ship they are
// merged by stated type.
const UNNAMED = { test: (name) => !/^(uss|usns|uscgc)\s/i.test(name) };
// One ship is written many ways: with or without USS, with a hull number, with any kind of quote marks.
const shipKey = (name) => String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\b(uss|usns|uscgc)\b/g, ' ').replace(/\b[a-z]{2,4}[- ]?\d{1,4}\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

function mergeShips(raw) {
  // A report that leaves out "USS" is still that ship when another report gives the same name with it.
  const known = new Map(raw.filter((r) => !UNNAMED.test(r.name)).map((r) => [shipKey(r.name), r.name.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[«»“”]/g, '"').replace(/[‘’]/g, "'").trim()]));
  const list = raw.map((r) => (known.has(shipKey(r.name)) ? { ...r, name: known.get(shipKey(r.name)) } : r));
  const precision = (r) => (r.near && r.distance_nm != null && r.bearing ? 3 : r.near && r.distance_nm != null ? 2 : r.near ? 1 : 0);
  const at = (r) => Date.parse(r.ts) || 0;
  const anyNamed = list.some((r) => !UNNAMED.test(r.name));
  const groups = new Map();
  const loose = [];
  for (const r of list) {
    if (anyNamed && UNNAMED.test(r.name)) {
      loose.push({ ...r, unnamed: true });
      continue;
    }
    const key = UNNAMED.test(r.name) ? `unnamed ${(r.type || '').toLowerCase()}` : shipKey(r.name);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const ships = [...groups.values()].map((reports) => {
    reports.sort((a, b) => at(b) - at(a));
    const best = [...reports].sort((a, b) => precision(b) - precision(a) || at(b) - at(a))[0];
    return { ...best, ts: reports[0].ts, reports, named: reports.length };
  }).sort((a, b) => Number(UNNAMED.test(a.name)) - Number(UNNAMED.test(b.name)) || at(b) - at(a));
  if (loose.length) {
    const most = ships.filter((s) => !UNNAMED.test(s.name)).sort((a, b) => b.reports.length - a.reports.length)[0];
    most.reports = [...most.reports, ...loose.sort((a, b) => at(b) - at(a))];
  }
  return ships;
}

// ---------- strikes ----------

// Places as headlines write them.
const PLACE_WORDS = Object.keys(STRIKE_PLACES).map((n) => [n, new RegExp(`(?<![a-záéíóúñ])${n === 'Havana' ? '(?:la )?(?:havana|habana)' : n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[aeioun]/gi, (c) => ({ a: '[aá]', e: '[eé]', i: '[ií]', o: '[oó]', u: '[uúü]', n: '[nñ]' })[c.toLowerCase()])}(?![a-záéíóúñ])`, 'i')]);
const HIT = /\b(destroy\w*|destru\w*|struck|strikes? (?:on|hit|against)|hits?|bomb\w*|bombarde\w*|alcanz\w*|impact\w*|targets?|targeted|explosi\w+)\b/i;
const TARGET = /\b(?:strikes? (?:on|against)|destroys?|destroyed|hits?|struck|bombs?|bombed|targets?|targeted|destruye|destruy[oó]|alcanz[oó]|bombardea|bombarde[oó])\s+(?:an?\s+|the\s+|el\s+|la\s+|los\s+|las\s+|un\s+|una\s+)?([^,.;:]{3,48})/i;

// The town a text names. Miami's Little Havana is not Havana.
const placeIn = (text) => PLACE_WORDS.find(([, re]) => re.test(String(text).replace(/(little havana|peque[nñ]a habana)/gi, ' ')))?.[0] || null;
// What was hit, in the text's own words. "destroys Havana naval shipyard" names the place inside the
// target, so the place is taken out of it.
function targetIn(text, place) {
  const t = TARGET.exec(text)?.[1] || '';
  const clean = t.replace(PLACE_WORDS.find(([n]) => n === place)[1], ' ').replace(/^\s*(an?|the)\s+/i, '').replace(/\s+(in|en|de|of|near)\s*$/i, '').replace(/\s+/g, ' ').trim();
  return clean.length >= 4 && !/^(cuba|trump|us|u\.s\.|de|del|a|al|on|in|en|por|contra|ee|eeuu|by|with|after|as)\b/i.test(clean) ? clean : '';
}

// Where the United States is reported to have struck. Two kinds of report count: a government account
// saying so, and two or more separate outlets naming the same town in a headline about a hit. One
// entry per town.
function strikeList() {
  const now = Date.now();
  const by = new Map();
  const at = (place) => by.get(place) || by.set(place, { place, pos: STRIKE_PLACES[place] || null, targets: [], official: [], press: [] }).get(place);
  const add = (list, t) => { const v = String(t || '').trim(); if (v && !list.some((x) => x.toLowerCase() === v.toLowerCase())) list.push(v); };
  const official = (k) => {
    const e = at(k.place || '');
    add(e.targets, k.target);
    if (!e.official.some((o) => o.url === k.url)) e.official.push(k);
  };
  for (const k of [...CONFIRMED_STRIKES, ...(state.x?.strikes || [])]) official(k);
  // A government account's own post that names a town as hit.
  for (const p of state.x?.gov || []) {
    const text = p.text_en || p.text || '';
    const place = placeIn(text);
    if (!place || !HIT.test(text) || /[?¿]/.test(text)) continue;
    official({ place, target: targetIn(text, place), handle: p.handle, ts: p.ts, url: p.url, quote: text.slice(0, 200) });
  }
  for (const i of buildItems()) {
    if (i.lane === 'accounts' || i.lane === 'state' || now - Date.parse(i.ts) > 48 * 3600e3) continue;
    if (!HIT.test(i.title) || !saysAttack(i.title)) continue;
    const place = placeIn(i.title);
    if (!place) continue;
    const e = at(place);
    if (!e.press.some((x) => x.sourceName === i.sourceName)) e.press.push(i);
    if (e.press.length <= 3) add(e.targets, targetIn(i.title, place));
  }
  return [...by.values()].filter((e) => e.official.length || e.press.length >= 2).map((e) => {
    const ts = [...e.official.map((k) => k.ts), ...e.press.map((i) => i.ts)].sort()[0];
    const lead = e.official[0] || null;
    return { ...e, targets: e.targets.slice(0, 3), ts, url: lead?.url || e.press[0]?.url, quote: lead?.quote || e.press[0]?.title || '', by: lead ? `@${lead.handle}` : `${e.press.length} ${tr(e.press.length === 1 ? 'outlet' : 'outlets')}` };
  }).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
}

function renderStrikes() {
  const list = strikeList();
  planes?.setStrikes(list);
  const box = $('#strike-box');
  if (!box) return;
  box.hidden = !list.length;
  $('#strike-list').replaceChildren(...list.map((k) => h('li', {},
    h('b', {}, k.place ? trv(k.place) : tr('Place not given')),
    k.targets.length ? `: ${k.targets.join(', ')}` : '',
    ' ',
    h('a', { class: 'src', href: k.url, target: '_blank', rel: 'noopener' }, `${k.by}${k.official.length && k.press.length ? ` + ${k.press.length} ${tr(k.press.length === 1 ? 'outlet' : 'outlets')}` : ''} · ${since(k.ts)}`),
  )));
}

// One ship or aircraft type. Closed, it shows the picture, the name and one line. Opening it shows
// what it can do, its weapons and where the report came from. Open cards stay open when the list is redrawn.
const openCards = new Set();
function forceCard({ key, cls, figure, name, kind, brief, more }) {
  const line = [brief].flat().filter(Boolean);
  const d = h('details', {},
    h('summary', {},
      figure,
      h('div', { class: 'fhead' },
        h('p', { class: 'fname' }, h('b', {}, name), h('span', { class: 'kind' }, kind)),
        line.length ? h('p', { class: 'nums' }, line) : null,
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

// Troops and missiles a ship or aircraft can carry, when it carries any.
const numbers = (troops, missiles, unit) =>
  troops || missiles
    ? h('span', { class: 'figs' }, troops ? h('b', {}, trf('troops', `${num(troops)} troops`, num(troops))) : null, troops && missiles ? ' · ' : null, missiles ? h('b', {}, `${num(missiles)} ${tr(unit)}`) : null)
    : null;

// Hull numbers such as "LHD-3" say what kind of ship it is. The page prints the kind.
const HULL = { CVN: 'Aircraft carrier', LHD: 'Amphibious assault ship', LHA: 'Amphibious assault ship', LPD: 'Amphibious transport ship', LSD: 'Dock landing ship', ESB: 'Expeditionary sea base', DDG: 'Destroyer', CG: 'Cruiser', LCS: 'Littoral combat ship', SSN: 'Submarine', SSGN: 'Submarine', 'T-AH': 'Hospital ship', 'T-AO': 'Fleet oiler', 'T-AKE': 'Supply ship', WMSL: 'Coast Guard cutter' };
const hullKind = (hull) => tr(HULL[String(hull || '').replace(/-?\d+$/, '')] || 'Navy ship');
// Accounts of large news outlets. A report from one of them is shown ahead of others.
const BIG_ACCOUNTS = new Set(['reuters', 'ap', 'bbcworld', 'bbcbreaking', 'foxnews', 'nytimes', 'cnn', 'wsj', 'business', 'nbcnews', 'cbsnews', 'abc', 'washingtonpost', 'miamiherald', 'axios', 'politico', 'afp', 'france24']);
const reportRank = (r) => (r.unnamed ? -1 : 0) + (BIG_ACCOUNTS.has(String(r.handle || '').toLowerCase()) ? 2 : 0) + (/\b(reuters|associated press|verified)\b/i.test(r.quote || '') ? 1 : 0);

function reportLine(r) {
  return h('p', { class: 'seen' }, `“${r.quote}” `, h('span', { class: 'src' }, `${since(r.ts)} · `, r.url ? link(r.url, r.handle ? `@${r.handle}` : tr('source')) : tr('source not linked')));
}

// Ships reported in posts, then ships that only the weekly Navy tracker names. One list, so the page
// gives one answer to "which ships are near Cuba".
let shipsSig = '';
function renderShips() {
  const x = state.x;
  const ships = state.ships || [];
  const now = Date.now();
  const tracker = fleetNear(state.signals?.fleet, now)?.post;
  const tracked = new Map((tracker?.ships || []).map((t) => [shipKey(t.name), t]));
  const sig = JSON.stringify([ships.map((s) => [s.name, s.ts, s.reports.length, s.placed, s.area, s.loose]), tracker?.date, [...tracked.keys()], x?.off, Math.floor(now / 600000)]);
  if (sig === shipsSig) return;
  shipsSig = sig;
  const trackerDay = tracker ? dayMonth.format(new Date(tracker.date)) : '';
  const rows = ships.map((s) => {
    const info = shipInfo(s.name, s.type);
    const also = tracked.get(shipKey(s.name));
    const ranked = [...s.reports].sort((a, b) => reportRank(b) - reportRank(a) || (Date.parse(b.ts) || 0) - (Date.parse(a.ts) || 0));
    const rest = ranked.slice(2);
    return forceCard({
      key: `ship:${s.name}`,
      cls: 'is-ship',
      figure: shipPhoto(s, info),
      name: trf('shipName', s.name, s.name),
      kind: info ? tr(info.cls) : s.type ? trv(s.type) : tr('type not identified'),
      brief: [info ? numbers(info.troops, info.missiles, 'launch cells') : null, info && (info.troops || info.missiles) ? ' · ' : null, trf('shipReported', s.named > 1 ? `${s.named} reports, latest ${since(s.ts)}` : `reported ${since(s.ts)}`, s.named, since(s.ts))],
      more: [
        info ? h('p', { class: 'can' }, tr(info.can)) : h('p', { class: 'can dim' }, tr('The report does not say what kind of ship this is.')),
        info ? h('p', { class: 'arms' }, h('span', {}, tr('Weapons: ')), tr(info.arms)) : null,
        info?.count ? h('p', { class: 'nums' }, tr(info.count)) : null,
        s.placed ? (s.area ? null : h('p', { class: 'src' }, trf('drawnWithin', `Drawn within about ${s.loose} nautical miles of where the most precise report puts it.`, s.loose))) : h('p', { class: 'src' }, tr('No report names a place, so it is listed in the corner of the map and not drawn at a spot.')),
        also ? h('p', { class: 'src' }, trf('alsoInTracker', `Also named in the weekly Navy tracker of ${trackerDay}, in the ${also.region}.`, trackerDay, also.region)) : null,
        ...ranked.slice(0, 2).map(reportLine),
        rest.length ? h('details', { class: 'fold' }, h('summary', {}, trf('morePosts', rest.length === 1 ? '1 more post' : `${rest.length} more posts`, rest.length)), rest.map(reportLine)) : null,
      ],
    });
  });
  const listed = new Set(ships.map((s) => shipKey(s.name)));
  const fromTracker = (tracker?.ships || []).filter((t) => !listed.has(shipKey(t.name))).map((t) => {
    const info = shipInfo(t.name, '');
    return forceCard({
      key: `fleet:${t.name}`,
      cls: 'is-ship',
      figure: shipPhoto({ name: t.name, quote: '' }, info),
      name: t.name,
      kind: info ? tr(info.cls) : hullKind(t.hull),
      brief: [info ? numbers(info.troops, info.missiles, 'launch cells') : null, info && (info.troops || info.missiles) ? ' · ' : null, trf('trackerBrief', `Weekly Navy tracker, ${trackerDay} · ${t.region}`, trackerDay, t.region)],
      more: [
        info ? h('p', { class: 'can' }, tr(info.can)) : null,
        info ? h('p', { class: 'arms' }, h('span', {}, tr('Weapons: ')), tr(info.arms)) : null,
        info?.count ? h('p', { class: 'nums' }, tr(info.count)) : null,
        h('p', { class: 'src' }, tr('Named in the weekly Fleet and Marine Tracker of USNI News (US Naval Institute), which gives a region and no position, so it is not drawn on the map. '), link(tracker.url, trf('trackerOf', `Tracker of ${trackerDay}`, trackerDay))),
      ],
    });
  });
  $('#ship-list').replaceChildren(...rows, ...fromTracker);
  if (!rows.length && !fromTracker.length) $('#ship-list').replaceChildren(h('li', { class: 'none' }, x?.off ? tr('Ship reports are off.') : tr('No ship position reported in the past 48 hours.')));
}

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

// Military aircraft in view right now, grouped by type, with what that type is for and where they are.
let milSig = '';
function renderForces() {
  const mil = (state.aircraft?.list || []).filter((a) => a.cls === 'mil');
  const groups = new Map();
  for (const a of mil) {
    const key = a.type || '?';
    if (!groups.has(key)) groups.set(key, { n: 0, home: 0, base: null });
    const g = groups.get(key);
    const base = homeBase(a);
    g.n++;
    if (base) {
      g.home++;
      g.base = base;
    }
  }
  const sig = JSON.stringify([...groups]);
  if (sig === milSig) return;
  milSig = sig;
  const rows = [...groups].sort((a, b) => Number(!!AIRCRAFT[b[0]]) - Number(!!AIRCRAFT[a[0]]) || b[1].n - a[1].n);
  $('#mil-list').replaceChildren(
    ...rows.map(([type, g]) => {
      const info = AIRCRAFT[type];
      // An aircraft within 15 nautical miles of its home base is said to be there, not "in view" near Cuba.
      const where = trf('typeWhere', !g.home
        ? `${g.n} in view`
        : g.home < g.n
          ? `${g.n} in view, ${g.home} of them at home in ${g.base.town}`
          : g.n === 1
            ? `1 at its home base in ${g.base.town}`
            : `${g.n} at their home base in ${g.base.town}`, g.n, g.home, g.base?.town);
      return forceCard({
        key: `air:${type}`,
        cls: 'is-air',
        figure: photo(info ? [info.wiki] : [], 'air'),
        name: info ? trv(info.name) : type === '?' ? tr('Type not broadcast') : trf('typeCode', `Type ${type}`, type),
        kind: info ? `${tr(info.role)} · ${where}` : where,
        brief: info ? numbers(info.troops * g.n, info.missiles * g.n, 'missiles') : null,
        more: [
          info ? h('p', { class: 'can' }, tr(info.can)) : h('p', { class: 'can dim' }, tr('No description for this type yet.')),
          info ? h('p', { class: 'arms' }, h('span', {}, tr('Weapons: ')), tr(info.arms)) : null,
          info && (info.troops || info.missiles) ? h('p', { class: 'nums' }, trf('upToEach', `Up to ${info.troops ? `${info.troops} troops` : `${info.missiles} missiles`} each.`, info.troops, info.missiles)) : null,
          g.home ? h('p', { class: 'src' }, trf('basedAt', `${g.base.name} in ${g.base.town} is where this type is based.`, trv(g.base.name), g.base.town)) : null,
        ],
      });
    }),
  );
  if (!rows.length) $('#mil-list').replaceChildren(h('li', { class: 'none' }, state.aircraft?.ok ? tr('No military aircraft visible between Florida and Jamaica right now.') : tr('Waiting for aircraft data.')));
}


// ---------- prediction markets: the main chart near the top, the rest under "More markets" ----------

const RANGES = [['d', tr('24 hours'), 'hours'], ['w', tr('7 days'), 'days'], ['m', tr('30 days'), 'days'], ['all', tr('All'), 'months']];
const shortDate = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', day: 'numeric', month: 'short', year: 'numeric' });
const dayMonth = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', day: 'numeric', month: 'short' });
// Sums of money to two figures: "$1.0M", "$868K". The exact dollar adds nothing.
const money = (n) => trf('money', n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n || 0)}`, n || 0);
// Markets close at midnight US Eastern time, so the last full day is the day before the stated end.
const lastDay = (m) => new Date(Date.parse(m.ends) - 6 * 3600e3);

// The market's own rules are legal text. For the strike market the page says the same in one sentence,
// and for any other market it leaves the full text behind a tap.
function rulesNote(m) {
  if (!m.rules) return null;
  if (/drone, missile,? or air strike/i.test(m.rules) && /soil of Cuba/i.test(m.rules) && m.ends) {
    return h('p', { class: 'cap rules' }, trf('yesMeans', `Yes means a US drone, missile or air strike on Cuban soil, announced or credibly reported by the end of ${dayMonth.format(lastDay(m))}.`, dayMonth.format(lastDay(m))));
  }
  return h('details', { class: 'fold' }, h('summary', {}, tr('What counts as yes'), enMark(true)), h('p', { class: 'cap', lang: ES ? 'en' : null }, m.rules));
}

function marketChart(m, big, marks) {
  const c = m.change24;
  const [key, , span] = RANGES.find((r) => r[0] === state.range);
  const series = m.hist?.[key];
  const box = h('div', { class: 'chart' });
  // The headline of the event behind a numbered mark. It starts on the newest one, and a tap on a mark shows that one.
  const note = h('p', { class: 'cap marknote', 'aria-live': 'polite' });
  const showMark = (x) => x && note.replaceChildren(h('b', {}, String(x.n)), h('time', {}, `${dayMonth.format(new Date(x.t))}, ${hhmm.format(new Date(x.t))}`), link(x.url, [x.title, enMark(x.en)]));
  const volume = trf('betVolume', `${money(m.volume24 || 0)} bet in the past day, ${money(m.volume)} in all.`, money(m.volume24 || 0), money(m.volume));
  const inRange = series?.length > 1 ? marks.filter((x) => x.t >= series[0][0]) : [];
  const node = h('article', { class: `market${big ? ' is-big' : ''}` },
    h('header', {},
      h('h3', {}, link(m.url, [m.question, enMark(true)])),
      h('p', { class: 'now' }, h('b', {}, pct(m.prob)), h('span', {}, c == null ? tr('no figure for the past day') : c === 0 ? tr('flat over the past day') : trf('pointsInDay', `${c > 0 ? '▲' : '▼'} ${Math.abs(c) === 1 ? '1 point' : `${num(Math.abs(c), 1)} points`} in a day`, c > 0 ? '▲' : '▼', Math.abs(c), num(Math.abs(c), 1)))),
    ),
    box,
    big && inRange.length ? note : null,
    h('p', { class: 'cap' }, big && m.ends ? trf('closesOn', `Closes ${dayMonth.format(lastDay(m))}. ${volume}`, dayMonth.format(lastDay(m)), volume) : volume),
    big ? rulesNote(m) : null,
  );
  if (series?.length > 1) {
    queueMicrotask(() => lineChart(box, series, { fmt: pct, zero: false, height: big ? 240 : 130, span, marks: big ? marks : [], onMark: showMark, label: trf('chanceOfYes', `${m.question} Chance of yes`, m.question) }));
    if (big) showMark(inRange[inRange.length - 1]);
  } else box.replaceWith(h('p', { class: 'cap' }, tr('No price history for this range.')));
  return node;
}

// What a trade amounts to in plain words. A share of No pays out if it does not happen.
function betWords(t) {
  const bought = /^b/i.test(t.side);
  const no = t.outcome === 'No';
  return bought ? (no ? tr('bet against') : tr('bet on')) : no ? tr('cashed out of a bet against') : tr('cashed out of a bet on');
}

let marketsSig = '';
function renderMarkets(r) {
  const mk = state.signals?.markets || {};
  const pickd = chartedMarkets(mk.items || []);

  // Up to three events inside the chart's range, the most widely carried first, numbered by time.
  const lead = pickd[0];
  const series = lead?.hist?.[state.range] || [];
  // Marks are drawn on the day and week views only: on longer views they would all sit on the last few pixels.
  const from = ['d', 'w'].includes(state.range) ? series[0]?.[0] || Infinity : Infinity;
  const marks = (r?.events || [])
    .filter((st) => (st.confirmed || st.outlets.length >= 2) && st.first >= from)
    .sort((x, y) => y.outlets.length - x.outlets.length)
    .slice(0, 3)
    .sort((x, y) => x.first - y.first)
    .map((st, i) => ({ t: st.first, n: i + 1, title: asWritten(st.lead), url: st.lead.url, en: inEnglish(st.lead) }));

  const sig = JSON.stringify([state.range, pickd.map((m) => [m.question, m.prob, m.change24, m.hist?.[state.range]?.at(-1)]), marks.map((x) => [x.t, x.title]), mk.ladders, mk.bigTrades]);
  if (sig === marketsSig) return;
  marketsSig = sig;
  $('#mk-empty').hidden = pickd.length > 0;
  $('#mk-big').replaceChildren(...pickd.slice(0, 1).map((m) => marketChart(m, true, marks)));
  $('#mk-small').replaceChildren(...pickd.slice(1, 3).map((m) => marketChart(m, false, [])));
  $('#more-markets').hidden = pickd.length < 2 && !mk.ladders?.length && !mk.bigTrades?.length;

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
      ? h('ul', {}, trades.slice(0, 3).map((t) => h('li', {}, h('b', {}, `$${num(t.cash)}`), h('span', {}, h('em', {}, betWords(t)), ': ', link(t.url, [t.question, enMark(true)])), h('span', { class: 'when' }, since(t.ts)))))
      : h('p', { class: 'cap' }, tr('No single bet of $1,000 or more seen in the past day.')),
    h('p', { class: 'cap' }, tr('The biggest single bets of the past day. Big money is not inside knowledge.')),
  );
}

// ---------- warning signs: one grid of tiles, each opening to its detail ----------
// Six of the tiles are the six readings that decide the level (see watch.js). The seventh, US airliners,
// is the flight count that the Airspace reading also uses, shown on its own because it is the plainest sign.

const TFR_KIND = { vip: tr('VIP travel'), security: tr('Security'), special: tr('Special'), hazards: tr('Hazard'), 'uas public gathering': tr('Drone ban at an event') };
const SURGE_SERIES = [{ key: 'tanker', name: tr('Tankers'), color: '#338ced' }, { key: 'airlift', name: tr('Transports'), color: '#00a888' }, { key: 'watch', name: tr('Surveillance'), color: '#9887ef' }];
const RANKS = [tr('No warning'), tr('Take care'), tr('Avoid non-essential travel'), tr('Avoid all travel')];
const clock = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const cap = (...text) => h('p', { class: 'cap' }, ...text);
const stale = (sig) => (sig && !sig.ok && sig.at ? h('p', { class: 'cap warn' }, trf('staleReading', `Could not be read just now. Showing the reading of ${clock.format(new Date(sig.at))}.`, clock.format(new Date(sig.at)))) : null);
const stateTag = (st) => h('span', { class: `state is-${st}` }, STATE_WORD[st]);
// "Miami, Fort Lauderdale and Stuart"
const listWords = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

// Outlets are named as readers know them: feed titles carry slogans and odd capitals.
const OUTLET_NAMES = { 'EL PAÍS': 'El País', MILENIO: 'Milenio', 'Clarin.com': 'Clarín', 'Bloomberg.com': 'Bloomberg', upi: 'UPI', 'Time Magazine': 'Time' };
const outletName = (n) => {
  const base = String(n).split(/\s+[-–|]\s+/)[0].trim();
  return OUTLET_NAMES[base] || base.replace(/\.com$/i, '');
};
const outletNames = (list) => [...new Set(list.map(outletName))];

// The sentences of a reading that its tile does not already show, then its notes.
const said = (i) => ([...(i.rest || []), ...(i.notes || [])].length ? h('div', { class: 'notes' }, [...(i.rest || []), ...(i.notes || [])].map((n) => h('p', {}, n))) : null);

function evidenceBlock(i) {
  const list = asEvents(i.evidence || []);
  if (!list.length) return [];
  return [
    h('h4', {}, tr('Reports behind this reading')),
    h('ul', { class: 'evidence' },
      list.map((e) => {
        const names = outletNames(e.outlets || []);
        return h('li', {},
          link(e.url, e.title),
          h('span', { class: 'src' }, `${since(e.ts)} · ${e.official && names.length < 2 ? tr('official source') : trf('outletsList', `${plural(names.length, 'outlet')}: ${names.slice(0, 4).join(', ')}`, names.length, names.slice(0, 4).join(', '))}`, e.en ? [' · ', enMark(true)] : null),
        );
      }),
    ),
  ];
}

// Tankers and transports seen today, as a part of the ships and aircraft tile.
function tankerBlock(surge) {
  const head = (st) => h('h4', {}, tr('Tankers and transports '), st ? stateTag(st) : null);
  if (!surge?.days?.length) return { nodes: [head(null), cap(tr('Counting has just started.'))] };
  const r = tankerSurge(surge);
  const today = surge.days.find((d) => d.d === surge.today) || { tanker: 0, airlift: 0, watch: 0 };
  // With no usual day yet, a count below the fixed surge line cannot be called usual.
  const st = r?.high ? 'changed' : r?.usual != null ? 'normal' : 'new';
  // A chart of one or two days is an empty chart, so it waits for a third.
  const box = surge.days.length >= 3 ? h('div', { class: 'chart' }) : null;
  return {
    nodes: [
      head(st),
      h('p', { class: 'reading' }, trf('tankersToday', `${plural(today.tanker, 'tanker')} and ${plural(today.airlift, 'transport')} seen today. Refuelling tankers and transports gather before an operation.`, today.tanker, today.airlift)),
      cap(r?.usual != null
        ? trf('usualTankers', `The usual number is ${r.usual} tankers a day. Three times that, and at least 6, counts as a surge.`, r.usual)
        : trf('countingStarted', `Counting started ${dayMonth.format(new Date(surge.since))}. Too new to compare: until there is a usual day, 10 or more tankers in a day counts as a surge.`, dayMonth.format(new Date(surge.since)))),
      box,
      box ? h('ul', { class: 'legend' }, SURGE_SERIES.map((sr) => h('li', {}, h('span', { class: 'sw', style: `background:${sr.color}` }), sr.name))) : null,
    ],
    after: box ? () => barChart(box, surge.days, SURGE_SERIES, { height: 130, label: tr('Military tankers, transports and surveillance aircraft seen per day') }) : null,
  };
}

// Ships the weekly Navy tracker names, as a part of the ships and aircraft tile. The ships themselves
// are in the list beside the map.
function navyBlock(fleet) {
  const posts = fleet?.posts || [];
  if (!posts.length) return { nodes: [] };
  const p0 = posts[0];
  const ships = (p0.ships || []).map((x) => `${x.name} (${(shipInfo(x.name, '') ? tr(shipInfo(x.name, '').cls) : hullKind(x.hull)).toLowerCase()})`);
  const box = h('div', { class: 'chart' });
  const pts = [...posts].reverse().map((q) => [Date.parse(q.date), q.near]);
  return {
    nodes: [
      h('h4', {}, tr('Navy ships')),
      stale(fleet),
      h('p', { class: 'reading' },
        ships.length ? trf('trackerNamesShips', `The weekly Navy tracker of ${dayMonth.format(new Date(p0.date))} names ${plural(ships.length, 'ship')} in nearby waters: ${listWords(ships)}. `, dayMonth.format(new Date(p0.date)), ships) : tr('The latest weekly Navy tracker names no ship in nearby waters. '),
        ships.length ? h('a', { href: '#aircraft' }, ships.length === 1 ? tr('It is listed beside the map.') : tr('They are listed beside the map.')) : null,
      ),
      pts.length > 1 ? cap(tr('Ships named nearby, week by week:')) : null,
      pts.length > 1 ? box : null,
      cap(link(p0.url, trf('trackerOf', `Tracker of ${shortDate.format(new Date(p0.date))}`, shortDate.format(new Date(p0.date)))), tr(', from USNI News (US Naval Institute). It lists mainly carrier and amphibious groups and no submarines.')),
    ],
    after: pts.length > 1 ? () => lineChart(box, pts, { fmt: (v) => String(Math.round(v)), zero: true, height: 120, span: 'months', label: tr('Ships named in nearby waters, by week') }) : null,
  };
}

function tileForces(i) {
  const tank = tankerBlock(state.history?.surge);
  const navy = navyBlock(state.signals?.fleet);
  return {
    id: 'posture', label: LABEL.posture, state: shownState(i), big: i.head, sub: i.sub,
    detail: [said(i), ...tank.nodes, ...navy.nodes, ...evidenceBlock(i)],
    after: () => { tank.after?.(); navy.after?.(); },
  };
}

// Towns the FAA's route names mention, so nine routes can be said in one sentence.
const FAA_TOWNS = ['Miami', 'Fort Lauderdale', 'Opa-locka', 'Boca Raton', 'West Palm Beach', 'Stuart', 'Key West', 'Naples', 'Fort Myers', 'Orlando', 'Tampa', 'San Juan'];
function reroutesNote(f, now) {
  const live = (f.advisories || []).filter((x) => x.cause === 'special' && (!x.ends || Date.parse(x.ends) > now));
  if (!live.length) return null;
  const names = live.map((x) => x.name).join(' · ');
  const towns = FAA_TOWNS.filter((t) => new RegExp(`\\b${t}\\b`, 'i').test(names));
  const mostlyPrivate = live.filter((x) => /private aircraft/i.test(`${x.name} ${x.why}`)).length > live.length / 2;
  const ends = live.map((x) => x.ends).filter(Boolean).sort().pop();
  const longer = live.some((x) => x.extension);
  return h('p', { class: 'reading' },
    trf('reroutesInto', towns.length ? `${plural(live.length, 'flight reroute')} into ${listWords(towns)}.` : `${plural(live.length, 'flight reroute')} around Florida.`, live.length, towns),
    mostlyPrivate ? tr(' Most are for private aircraft.') : '',
    ends ? trf('inForceUntil', longer ? ` In force until ${clock.format(new Date(ends))} Havana time, and may be extended.` : ` In force until ${clock.format(new Date(ends))} Havana time.`, clock.format(new Date(ends)), longer) : '',
    tr(' The FAA does not say what the "special operations" are. '),
    link('https://www.fly.faa.gov/adv/advADB', [tr('The list at the FAA'), enMark(true)]),
  );
}

function tileAirspace(i, f, now) {
  const detail = [stale(f), said(i)];
  if (f?.parts) {
    if (f.parts.advisories !== true) detail.push(cap(tr('Route advisories could not be read.')));
    else if (reroutesNote(f, now)) detail.push(h('h4', {}, tr('Flight reroutes')), reroutesNote(f, now));
    // Standing restrictions, such as the one over a theme park, are not news. Only those of the past week are listed.
    const fresh = (f.parts.tfrs === true ? f.tfrs : []).filter((x) => x.created && now - Date.parse(`${x.created}T12:00:00Z`) < 7 * 864e5);
    if (fresh.length) {
      detail.push(
        h('h4', {}, tr('Flight restrictions new this week')),
        h('ul', { class: 'rows tight' }, fresh.slice(0, 6).map((x) => h('li', {}, h('div', {}, link(x.url, faaPlace(x.where)), h('span', { class: 'cap' }, ` ${TFR_KIND[x.type] || x.type}`)), h('span', { class: 'when' }, trf('sinceDate', `since ${dayMonth.format(new Date(`${x.created}T12:00:00Z`))}`, dayMonth.format(new Date(`${x.created}T12:00:00Z`))))))),
      );
    }
    if (f.parts.kicz === true && f.kicz.cuba.length) {
      detail.push(
        h('h4', {}, tr('US security notices to airlines that name Cuba')),
        h('ul', { class: 'rows stack' }, f.kicz.cuba.map((k) => h('li', {}, h('div', {}, link(k.url, [k.title, enMark(true)]), k.firstSeen ? h('p', { class: 'when' }, trf('newSince', `New ${since(k.firstSeen)}.`, since(k.firstSeen))) : null)))),
      );
    }
  }
  detail.push(...evidenceBlock(i));
  return { id: 'airspace', label: LABEL.airspace, state: shownState(i), big: i.head, sub: i.sub, detail };
}

function tileOfficials(i) {
  return {
    id: 'official', label: LABEL.official, state: shownState(i), big: i.head, sub: i.sub,
    detail: [
      said(i),
      i.posts?.length ? h('h4', {}, tr('Latest from officials')) : null,
      i.posts?.length ? h('ul', { class: 'evidence' }, i.posts.slice(0, 5).map((p) => h('li', {}, link(p.url, p.text), h('span', { class: 'src' }, `${since(p.ts)} · ${p.who}${p.x ? tr(' on X') : ''}`, p.en ? [' · ', enMark(true)] : null)))) : null,
      ...evidenceBlock(i),
    ],
  };
}

// Travel advice from four governments on one four-step scale.
function adviceRows(sg) {
  const us = sg.travel?.level ? [{ country: 'United States', rank: sg.travel.level - 1, text: trf('levelOf4', `Level ${sg.travel.level} of 4${sg.travel.departure ? `, embassy departure ${sg.travel.departure}` : ''}`, sg.travel.level, sg.travel.departure), ours: true, changed: sg.travel.changed, url: sg.travel.url }] : [];
  return [...us, ...(sg.advisories?.items || [])];
}
function tileDiplomacy(i, sg) {
  const adv = adviceRows(sg);
  const short = adv.map((x) => trf('countryRank', `${x.country.replace('United States', 'US').replace('United Kingdom', 'UK')} ${x.rank + 1}`, x.country, x.rank + 1)).join(', ');
  const scale = adv.length ? trf('adviceScale', `Travel advice on a scale of 4: ${short}.`, short) : '';
  return {
    id: 'diplomacy', label: LABEL.diplomacy, state: shownState(i), big: i.head, sub: i.state === 'normal' && scale ? scale : i.sub,
    detail: [
      stale(sg.advisories),
      i.state === 'normal' && scale ? h('div', { class: 'notes' }, h('p', {}, i.line)) : said(i),
      adv.length ? cap(tr('A government that tells its citizens to leave, or pulls embassy staff out, often acts on warnings the public has not seen.')) : null,
      adv.length ? h('ul', { class: 'advice' }, adv.map((x) => h('li', {},
        h('b', {}, link(x.url, trv(x.country))),
        h('span', { class: 'steps', role: 'img', 'aria-label': trf('nOf4', `${x.rank + 1} of 4`, x.rank + 1) }, [0, 1, 2, 3].map((k) => h('i', { class: k <= x.rank ? (x.rank === 3 ? 'on top' : 'on') : '' }))),
        // A government's wording that the dictionary does not know stays as the collector gave it, marked.
        h('span', { class: 'say' }, trv(x.text), enMark(!x.ours && trv(x.text) === x.text)),
        h('span', { class: 'when' }, x.changed ? trf('changedOn', `changed ${dateOf(x.changed, Date.now())}`, dateOf(x.changed, Date.now())) : ''),
      ))) : null,
      adv.length ? cap(trf('fourSteps', `Four steps: ${RANKS.join(', ')}. The current advice is mostly about shortages and blackouts. What to watch for is a move to the last step, or an ordered departure of US embassy staff.`, RANKS.join(', '))) : null,
      ...evidenceBlock(i),
    ],
  };
}

function tileInside(i) {
  const box = i.chart?.length > 1 ? h('div', { class: 'chart' }) : null;
  return {
    id: 'inside', label: LABEL.inside, state: shownState(i), big: i.head, sub: i.sub,
    detail: [
      said(i),
      box,
      box ? cap(tr('Network routes to Cuba visible worldwide over 7 days, as a share of the usual level. Source: IODA (Internet Outage Detection and Analysis).')) : null,
      ...evidenceBlock(i),
    ],
    after: box ? () => lineChart(box, i.chart, { fmt: (v) => `${Math.round(v)}%`, zero: true, height: 130, label: tr('Internet connectivity in Cuba over 7 days') }) : null,
  };
}

function tileMarket(i) {
  return {
    id: 'market', label: LABEL.market, state: shownState(i), big: i.head, sub: i.sub,
    detail: [said(i), i.market ? cap(h('a', { href: '#markets' }, tr('The chart is near the top of the page.'))) : null],
  };
}

// ---------- US airliners in Havana: the count, the flights in the air, today's board, the week ----------

const sv = (tag, attrs, ...kids) => h(tag, { ns: 'svg', ...attrs }, ...kids);
// Minute of the day in Havana, read from the same clock the page prints, so bars and labels always agree.
const havanaMinute = (ts) => { const [hr, mi] = hhmm.format(new Date(ts)).split(':').map(Number); return hr * 60 + mi; };
// The collector gives a flight's usual time as minutes after 05:00 UTC of the Havana day. This is that moment.
const usualAt = (cf, minute) => Date.parse(`${cf.today}T05:00:00Z`) + minute * 60000;
const PLANE = 'M21 12l-8-3V4.500c0-.800-.700-1.500-1.500-1.500S10 3.700 10 4.500V9l-8 3v2l8-1.500V17l-2 1.500V20l3.500-1 3.500 1v-1.500L13 17v-4.500l8 1.500z';

// What the flight data says right now, in the terms the page prints.
function flightFacts(cf, now) {
  const rows = cf.schedule || [];
  const r = cubaFlightsReading(cf, now) || { missing: [], stopped: false, usual: null };
  const count = (status) => rows.filter((x) => x.status === status).length;
  const next = rows.filter((x) => x.status === 'due').sort((x, y) => x.usual - y.usual)[0] || [...rows].sort((x, y) => x.usual - y.usual)[0] || null;
  const days = cf.gridDays || [];
  const k = days.indexOf(cf.today) - 1;
  const flew = k >= 0 ? rows.filter((x) => x.week?.[k]).length : 0;
  const nowMin = havanaMinute(now);
  const firstMin = rows.length ? Math.min(...rows.map((x) => havanaMinute(usualAt(cf, x.usual)))) : 0;
  const lastLeave = rows.length ? Math.max(...rows.map((x) => usualAt(cf, x.usual + (x.stay || 0)))) : 0;
  const lastMin = rows.length ? havanaMinute(lastLeave) : 0;
  return {
    r, rows, next, ground: cf.ground || [], seen: count('seen'), unwatched: count('unwatched'), missing: r.missing,
    // Nothing of today is settled until a flight has been seen or has gone missing.
    settled: count('seen') + r.missing.length > 0,
    yesterday: flew ? { flew, of: rows.length } : null,
    overnight: rows.length > 0 && (nowMin < firstMin || nowMin > lastMin), afterLast: rows.length > 0 && nowMin > lastMin, lastLeave,
  };
}

function tileAirliners(cf, now) {
  const t = { id: 'airliners', label: tr('US airliners'), state: 'unknown', big: tr('Not read yet'), sub: '', detail: [cap(tr('Waiting for flight data.'))] };
  if (!cf?.schedule) return t;
  const f = flightFacts(cf, now);
  t.state = f.r.stopped || f.missing.length >= 2 ? 'changed' : !f.rows.length && f.r.usual == null ? 'new' : 'normal';
  t.big = f.r.stopped
    ? tr('No US airline flight into Cuba for 24 hours')
    : f.missing.length
      ? trf('flightsMissingHead', f.missing.length === 1 ? '1 regular Havana flight missing today' : `${f.missing.length} regular Havana flights missing today`, f.missing.length)
      : f.settled
        ? trf('flightsSeenToday', `${f.seen} of ${f.rows.length - f.unwatched} regular flights seen today`, f.seen, f.rows.length - f.unwatched)
        : f.yesterday
          ? trf('flewYesterday', `${f.yesterday.flew} of ${f.yesterday.of} regular flights flew yesterday`, f.yesterday.flew, f.yesterday.of)
          : tr('No regular flight due yet');
  t.sub = f.ground.length
    ? trf('inCubaNow', `In Cuba now: ${f.ground.map((g) => flightName(g.call)).join(', ')}.`, f.ground.map((g) => flightName(g.call)).join(', '))
    : f.next
      ? trf('nextDue', `Next due: ${flightName(f.next.call)}, about ${hhmm.format(new Date(usualAt(cf, f.next.usual)))} Havana time.`, flightName(f.next.call), hhmm.format(new Date(usualAt(cf, f.next.usual))))
      : '';
  t.detail = [
    h('div', { class: 'notes' },
      h('p', {}, tr('An attack is unlikely while American airliners and their crews are in Cuba. Two regular flights missing in one day, or none seen for 24 hours, makes Airspace unusual.')),
      f.missing.length ? h('p', {}, trf('missingToday', `Missing today: ${f.missing.map((x) => flightName(x.call)).join(', ')}.`, f.missing.map((x) => flightName(x.call)).join(', '))) : null,
    ),
    cap(h('a', { href: '#flights' }, tr('The week of flights is further down the page.'))),
  ];
  return t;
}

// A strip from Miami to Havana with the flights in the air now. Receivers lose aircraft on the last stretch.
function routeStrip(cf, live, W) {
  const H = 96;
  const x0 = 34;
  const x1 = W - 78;
  const LOST = 24.2; // about where receivers lose them
  const X = (lat) => x0 + (x1 - x0) * Math.min(1, Math.max(0, (25.79 - lat) / (25.79 - 22.99)));
  const inCalls = new Set((cf.schedule || []).map((r) => r.call));
  const outCalls = new Set((cf.schedule || []).map((r) => r.ret).filter(Boolean));
  for (const x of cf.active || []) (x.dir === 'to' ? inCalls : outCalls).add(x.call);
  const flying = (live || []).filter((c) => (inCalls.has(c.call) || outCalls.has(c.call)) && c.lat > 23.2 && c.lat < 25.9 && c.lon > -83.8 && c.lon < -79.9);
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'strip', role: 'img', 'aria-label': tr('Flights between Miami and Havana now') });
  svg.append(
    sv('line', { class: 'rt', x1: x0, x2: X(LOST), y1: 48, y2: 48 }),
    sv('line', { class: 'rt lost', x1: X(LOST), x2: x1, y1: 48, y2: 48 }),
    sv('circle', { class: 'end', cx: x0, cy: 48, r: 5 }), sv('text', { class: 'city', x: x0, y: 80, 'text-anchor': 'middle' }, 'Miami'),
    sv('circle', { class: 'end', cx: x1, cy: 48, r: 5 }), sv('text', { class: 'city', x: x1, y: 80, 'text-anchor': 'middle' }, trv('Havana')),
    sv('text', { class: 'note', x: (X(LOST) + x1) / 2, y: 64, 'text-anchor': 'middle' }, tr('out of view')),
  );
  for (const c of flying) {
    const inbound = inCalls.has(c.call);
    const x = X(c.lat);
    const y = inbound ? 30 : 66;
    svg.append(
      sv('path', { class: 'pl', d: PLANE, transform: `translate(${x - 12} ${y - 12}) rotate(${inbound ? 90 : -90} 12 12)` }),
      sv('text', { class: 'call', x, y: inbound ? 16 : 92, 'text-anchor': 'middle' }, flightName(c.call)),
    );
  }
  (cf.ground || []).forEach((g, i) => {
    svg.append(sv('path', { class: 'pl parked', d: PLANE, transform: `translate(${x1 + 12 + i * 22} ${36})` }));
  });
  return { svg, flying };
}

// Today's regular flights on a clock: the usual slot as an outline, what was seen as a filled bar.
function dayBoard(cf, now, W) {
  const rows = cf.schedule || [];
  const narrow = W < 480;
  const left = Math.max(...rows.map((r) => flightName(r.call).length), 8) * 8 + 10;
  const right = 12;
  const rowH = 26;
  const H = 26 + rows.length * rowH + 6;
  const t0 = 300; // 05:00
  const t1 = 1260; // 21:00
  const X = (minute) => left + (W - left - right) * Math.min(1, Math.max(0, (minute - t0) / (t1 - t0)));
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'board', role: 'img', 'aria-label': tr("Today's regular flights to Havana") });
  for (let hr = 6; hr <= 20; hr += narrow ? 4 : 2) {
    svg.append(sv('line', { class: 'grid', x1: X(hr * 60), x2: X(hr * 60), y1: 18, y2: H - 4 }), sv('text', { class: 'tick', x: X(hr * 60), y: 12, 'text-anchor': 'middle' }, `${String(hr).padStart(2, '0')}:00`));
  }
  rows.forEach((r, i) => {
    const y = 26 + i * rowH;
    svg.append(sv('text', { class: 'rlabel', x: 0, y: y + 14 }, flightName(r.call)));
    // the usual slot
    const u = havanaMinute(usualAt(cf, r.usual));
    svg.append(sv('rect', { class: `slot is-${r.status}`, x: X(u), y: y + 3, width: Math.max(4, X(u + r.stay) - X(u)), height: 14, rx: 4 }));
    if (r.seen) {
      const a = havanaMinute(Date.parse(r.seen));
      const b = r.out ? havanaMinute(Date.parse(r.out.at)) : Math.max(a + 4, Math.min(havanaMinute(now), a + 300));
      svg.append(sv('rect', { class: `stay${r.out ? '' : ' open'}`, x: X(a), y: y + 3, width: Math.max(4, X(b) - X(a)), height: 14, rx: 4 }));
    }
    if (r.status === 'missing') svg.append(sv('text', { class: 'flag', x: X(u + r.stay) + 6, y: y + 14 }, tr('missing')));
  });
  const nowMin = havanaMinute(now);
  if (nowMin >= t0 && nowMin <= t1) svg.append(sv('line', { class: 'now', x1: X(nowMin), x2: X(nowMin), y1: 16, y2: H - 2 }));
  return svg;
}

// Which regular flights appeared on each of the past days. A dot per flight and day: the time shows
// in the line under the grid when a dot is tapped, so eight days fit across a phone.
function weekGrid(cf, note) {
  const rows = cf.schedule || [];
  const days = cf.gridDays || [];
  const full = new Set((cf.days || []).filter((d) => d.runs >= 200).map((d) => d.d));
  const dayLabel = (d) => dayMonth.format(new Date(`${d}T12:00:00Z`));
  const kinds = new Set();
  const table = h('table', { class: 'wk' },
    h('thead', {}, h('tr', {}, h('th', {}, ''), days.map((d) => h('th', { class: d === cf.today ? 'is-today' : '' },
      h('span', { class: 'w-long' }, d === cf.today ? tr('Today') : dayLabel(d)),
      h('span', { class: 'w-short', 'aria-hidden': 'true' }, String(Number(d.slice(8)))),
    )))),
    h('tbody', {}, rows.map((r) => h('tr', {},
      h('th', {}, flightName(r.call), h('span', {}, ` ${hhmm.format(new Date(usualAt(cf, r.usual)))}`)),
      r.week.map((at, k) => {
        const d = days[k];
        const kind = at ? 'seen' : d === cf.today ? (r.status === 'missing' ? 'miss' : r.status === 'due' ? 'due' : 'none') : full.has(d) ? 'miss' : 'none';
        kinds.add(kind);
        const what = at ? `dropped off tracking at ${hhmm.format(new Date(at))}` : kind === 'miss' ? 'not seen' : kind === 'due' ? 'still due' : 'not watched at that hour';
        const text = trf('dotText', `${flightName(r.call)}, ${d === cf.today ? 'today' : dayLabel(d)}: ${what}.`, flightName(r.call), d === cf.today ? null : dayLabel(d), at ? 'seen' : kind, at ? hhmm.format(new Date(at)) : null);
        return h('td', {}, h('button', { type: 'button', class: 'dotbtn', title: text, 'aria-label': text, onclick: () => { note.textContent = text; } }, h('i', { class: `cell is-${kind}` })));
      }),
    ))),
  );
  return { table, kinds };
}

let flightsSig = '';
function renderFlights() {
  const cf = state.history?.cubaFlights;
  const now = Date.now();
  const live = state.aircraft?.list || [];
  const body = $('#fl-body');
  if (!cf?.schedule) {
    body.replaceChildren(cap(tr('Waiting for flight data.')));
    return;
  }
  planes?.setWatched([...(cf.active || []).map((x) => x.call), ...(cf.schedule || []).flatMap((r) => [r.call, r.ret]).filter(Boolean)]);
  const f = flightFacts(cf, now);
  // Drawings are sized to the space they get, so their text stays readable on a phone.
  const W = Math.max(320, Math.min(640, innerWidth > 900 ? (body.clientWidth - 30) / 2 : body.clientWidth));
  const strip = routeStrip(cf, live, W);
  const sig = JSON.stringify([Math.round(W / 20), cf.ground, cf.schedule, cf.gridDays, strip.flying.map((c) => [c.call, Math.round(c.lat * 20)]), Math.floor(now / 300000)]);
  if (sig === flightsSig) return;
  flightsSig = sig;
  const at = (ts) => hhmm.format(new Date(ts));
  const total = f.rows.length;

  // Three figures. Each says something true at any hour: a zero at night is said to be normal, and a
  // day that was not counted shows the day before, not a zero.
  const inCuba = f.ground.length
    ? h('div', { class: 'fl-stat is-on' }, h('b', {}, String(f.ground.length)), h('span', {}, trf('statInCuba', `in Cuba now: ${f.ground.map((g) => `${flightName(g.call)} since ${at(g.since)}`).join(', ')}`, f.ground.map((g) => [flightName(g.call), at(g.since)]))))
    : h('div', { class: 'fl-stat' }, h('b', {}, '0'), h('span', {}, f.overnight ? trf('statOvernight', `US airliners in Cuba now. Normal overnight: the last one usually leaves around ${at(f.lastLeave)}.`, at(f.lastLeave)) : tr('US airliners in Cuba right now.')));
  const today = f.settled
    ? h('div', { class: 'fl-stat' }, h('b', {}, `${f.seen}/${total - f.unwatched}`), h('span', {}, tr("of today's regular flights seen so far")))
    : f.yesterday
      ? h('div', { class: 'fl-stat' }, h('b', {}, `${f.yesterday.flew}/${f.yesterday.of}`), h('span', {}, f.unwatched === total && f.afterLast ? tr("regular flights flew yesterday. Counting began after today's flights.") : f.unwatched === total ? tr('regular flights flew yesterday. Today is not counted yet.') : tr('regular flights flew yesterday.')))
      : h('div', { class: 'fl-stat' }, h('b', {}, '-'), h('span', {}, tr('no regular flight counted yet')));
  const upNext = f.missing.length
    ? h('div', { class: 'fl-stat is-miss' }, h('b', {}, String(f.missing.length)), h('span', {}, trf('statMissing', `missing today: ${f.missing.map((x) => flightName(x.call)).join(', ')}`, f.missing.map((x) => flightName(x.call)).join(', '))))
    : f.next
      ? h('div', { class: 'fl-stat' }, h('b', {}, at(usualAt(cf, f.next.usual))), h('span', {}, trf('statNext', `next due: ${flightName(f.next.call)}`, flightName(f.next.call))))
      : h('div', { class: 'fl-stat' }, h('b', {}, '-'), h('span', {}, tr('no timetable yet')));

  // The strip and the board are drawn only when they have something on them.
  const showStrip = strip.flying.length > 0 || f.ground.length > 0;
  const showBoard = f.rows.some((x) => x.seen || x.status === 'missing');
  const note = h('p', { class: 'cap wk-note', 'aria-live': 'polite' }, tr('Tap a dot for the time the flight dropped off tracking, about 20 minutes before landing. '), h('a', { href: 'method.html#flights' }, tr('How this works')));
  const week = weekGrid(cf, note);
  const KEY = { seen: tr('seen'), miss: tr('not seen'), due: tr('still due'), none: tr('not watched') };
  body.replaceChildren(...[
    h('div', { class: 'fl-top' }, inCuba, today, upNext),
    showStrip || showBoard
      ? h('div', { class: `fl-grid${showStrip && showBoard ? '' : ' is-one'}` },
          showStrip ? h('figure', {}, h('figcaption', {}, tr('In the air now')), strip.svg, cap(tr('Top lane flies to Havana, bottom lane back to Miami. Aircraft parked at the right are counted as on the ground.'))) : null,
          showBoard ? h('figure', {}, h('figcaption', {}, trf('todayInHavana', `Today in Havana time, ${dayMonth.format(new Date(`${cf.today}T12:00:00Z`))}`, dayMonth.format(new Date(`${cf.today}T12:00:00Z`)))), dayBoard(cf, now, W),
            h('ul', { class: 'legend' }, h('li', {}, h('span', { class: 'key slot' }), tr('usual time out of view')), h('li', {}, h('span', { class: 'key stay' }), tr('seen today')), h('li', {}, h('span', { class: 'key now' }), tr('now')))) : null,
        )
      : null,
    h('figure', { class: 'fl-week' }, h('figcaption', {}, tr('The past week')), week.table,
      h('ul', { class: 'legend' }, Object.keys(KEY).filter((k) => week.kinds.has(k)).map((k) => h('li', {}, h('i', { class: `cell is-${k}` }), KEY[k]))),
      note),
  ].filter(Boolean));
}

const TILE_RANK = { alarm: 0, changed: 1, new: 2, normal: 3, unknown: 4 };
const openSigns = new Set();
const tileDrawn = new Map(); // id -> { sig, node }
function renderSigns(r) {
  const sg = state.signals || {};
  const now = Date.now();
  const by = Object.fromEntries(r.indicators.map((i) => [i.id, i]));
  const tiles = [
    tileForces(by.posture),
    tileAirspace(by.airspace, sg.faa, now),
    tileAirliners(state.history?.cubaFlights, now),
    tileOfficials(by.official),
    tileDiplomacy(by.diplomacy, sg),
    tileInside(by.inside),
    tileMarket(by.market),
  ];
  // Unusual ones first. Tiles of the same state keep the order above.
  const order = tiles.map((t, k) => [t, k]).sort((a, b) => TILE_RANK[a[0].state] - TILE_RANK[b[0].state] || a[1] - b[1]).map(([t]) => t);
  for (const t of order) {
    const detail = h('div', { class: 'sdetail' }, t.detail.flat().filter(Boolean));
    const summary = h('summary', {},
      h('span', { class: 'slabel' }, t.label),
      stateTag(t.state),
      h('b', { class: 'sbig' }, t.big),
      t.sub ? h('span', { class: 'ssub' }, t.sub) : null,
      h('span', { class: 'smore' }, tr('Show detail')),
    );
    // A tile is rebuilt only when what it shows has changed, so an open one does not snap shut or
    // redraw its chart on every aircraft update.
    const sig = t.state + summary.innerHTML + detail.innerHTML;
    if (tileDrawn.get(t.id)?.sig === sig) continue;
    const d = h('details', { class: `sign is-${t.state}`, id: `sign-${t.id}` }, summary, detail);
    d.open = openSigns.has(t.id);
    // Charts are drawn when the tile opens, since a closed tile has no width to draw into.
    let painted = false;
    const paint = () => { if (d.open && !painted && t.after) { painted = true; t.after(); } };
    d.addEventListener('toggle', () => { if (d.open) openSigns.add(t.id); else openSigns.delete(t.id); paint(); });
    queueMicrotask(paint);
    tileDrawn.get(t.id)?.node.replaceWith(d);
    tileDrawn.set(t.id, { sig, node: d });
  }
  const box = $('#sign-tiles');
  const want = order.map((t) => tileDrawn.get(t.id).node);
  if (want.some((n, k) => box.children[k] !== n)) box.replaceChildren(...want);
}

// ---------- timeline ----------

// The list is rebuilt only when something it shows has changed: it holds clock times, not ages.
let timelineFrom = [];
function renderTimeline(r) {
  const from = [r.events, JSON.stringify(r.moves), state.view, state.allEvents, PHONE.matches, !state.news];
  if (from.every((v, i) => v === timelineFrom[i])) return;
  timelineFrom = from;
  const shown = r.events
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
      // Times in the list are Havana time, said once on the first date line.
      nodes.push(h('h3', { class: 'day' }, day ? d : trf('havanaTime', `${d}, Havana time`, d)));
      day = d;
    }
    if (s.move) {
      const m = s.move;
      nodes.push(
        h('article', { class: 'ev is-move' },
          h('time', { datetime: new Date(m.ts).toISOString(), title: havanaTime(m.ts) }, hhmm.format(new Date(m.ts))),
          h('div', {},
            link(m.url, trf('oddsMoved', `Odds ${m.delta > 0 ? 'rose' : 'fell'} from ${pct(m.from)} to ${pct(m.to)} within an hour: ${m.question}`, m.delta > 0, pct(m.from), pct(m.to), m.question), 'headline'),
            h('p', { class: 'meta' }, h('span', { class: 'mark' }, tr('Market move')), tr(' on Polymarket'), ES ? [' · ', enMark(true)] : null),
          ),
        ),
      );
      continue;
    }
    const names = outletNames(s.outlets);
    const weight = s.confirmed ? 'confirmed' : names.length >= 2 ? 'two' : 'single';
    const state_ = [...new Set(s.items.map((i) => outletName(i.sourceName)))];
    const list = names.length > 3 ? `${names.slice(0, 3).join(', ')} +${names.length - 3}` : names.join(', ');
    nodes.push(
      h('article', { class: `ev is-${weight}` },
        h('time', { datetime: new Date(s.first).toISOString(), title: havanaTime(s.first) }, hhmm.format(new Date(s.first))),
        h('div', {},
          link(s.lead.url, asWritten(s.lead), 'headline'),
          h('p', { class: 'meta' },
            names.length
              ? [h('span', { class: 'mark' }, s.official ? trf('officialAnd', names.length === 1 ? 'Official source' : `Official source and ${plural(names.length - 1, 'outlet')}`, names.length - 1) : trf('outletCount', plural(names.length, 'outlet'), names.length)), `: ${list}`]
              : [h('span', { class: 'mark' }, tr('Cuban state media only')), `: ${state_.slice(0, 3).join(', ')}`],
            // The original headline opens under the mark, by tap as well as by mouse. In Spanish the
            // original is the headline itself, so there is nothing to open, and a headline in English is marked.
            s.lead.orig && !ES ? h('details', { class: 'trn' }, h('summary', { title: 'Translated by AI. Tap for the original.' }, 'translated'), h('span', { lang: s.lead.lang === 'en' ? 'es' : s.lead.lang }, s.lead.orig)) : null,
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
      : tr('No event in the past two days was carried by two or more outlets. "Everything" shows single-outlet items.');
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
  renderStrikes(); // headlines may have arrived since the posts did
  // Each report's address leads to the event it is shown under.
  if (r.events !== eventsFrom) {
    eventsFrom = r.events;
    eventOf = new Map(r.events.flatMap((ev) => ev.items.map((i) => [i.url, ev])));
  }
  for (const step of [() => renderStatus(r), () => renderSigns(r), renderForces, () => lists && renderShips(), () => lists && renderTimeline(r), () => lists && renderMarkets(r), renderFlights]) {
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
