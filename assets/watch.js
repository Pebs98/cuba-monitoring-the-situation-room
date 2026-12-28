// The rules behind the page. Pure functions: the same inputs always give the same status.
// Everything here is published in plain words on the method page. Change both together.
// The sentences are written in English here. In Spanish, i18n.js swaps each for its Spanish form.

import { roleKind } from './aircraft.js';
import { SITES } from './sites.js';
import { ES, LOCALE, tr, trf, trv, asWritten, inEnglish, headline } from './i18n.js';

// The six warning signs that decide the level each read as usual, unusual or alarm.
// In the code those three are 'normal', 'changed' and 'alarm'.
export const LEVELS = [
  { id: 'quiet', name: tr('Quiet'), rule: tr('No warning sign at alarm level and fewer than three unusual.') },
  { id: 'elevated', name: tr('Elevated'), rule: tr('One warning sign at alarm level, or three or more unusual.') },
  { id: 'imminent', name: tr('Signs of imminent action'), rule: tr('Two or more warning signs at alarm level.') },
  { id: 'underway', name: tr('Attack reported under way'), rule: tr('Three or more separate outlets, or an official source, report strikes, bombing or a landing in progress.') },
];

const H = 3600e3;
const CONFIRM_OUTLETS = 3;

// ---------- stories: the same event from many outlets, counted once ----------

const STOP = new Set('the a an of to in on for and as at by with from is are its his her after over amid says say new de la el en los las del que y un una por con se su al es tras ante sobre para cuba cuban cubans cubano cubana eeuu ee uu us usa united states estados unidos'.split(' '));
// Words that mean the same thing in headlines, English and Spanish, folded to one token so that
// "US warship seen off coast" and "Avistan un buque de guerra frente a la costa" count as one story.
const SAME = {
  buque: 'warship', buques: 'warship', warships: 'warship', navio: 'warship', destructor: 'warship', destroyer: 'warship', guerra: '',
  seen: 'spotted', sighted: 'spotted', avistan: 'spotted', avistado: 'spotted', avistada: 'spotted', avista: 'spotted', avistaron: 'spotted', visto: 'spotted',
  costa: 'coast', costas: 'coast', frente: 'off', cerca: 'off', near: 'off',
  vuelos: 'flights', flight: 'flights', vuelo: 'flights', desvia: 'divert', desvio: 'divert', diverts: 'divert', diverted: 'divert', diversion: 'divert', reroutes: 'divert', rerouted: 'divert', ordeno: 'orders', ordered: 'orders', ordena: 'orders',
  diplomaticos: 'diplomats', diplomat: 'diplomats', diplomatic: 'diplomats', diplomaticas: 'diplomats', retira: 'withdraw', retirara: 'withdraw', retiro: 'withdraw', pulls: 'withdraw', pulled: 'withdraw', withdraws: 'withdraw', withdrawing: 'withdraw', downgrades: 'withdraw', downgraded: 'withdraw',
  militar: 'military', militares: 'military', ataque: 'strike', ataques: 'strike', strikes: 'strike', attack: 'strike', invasion: 'invasion', intervencion: 'invasion', intervention: 'invasion',
  trinidad: 'trinidad', tobago: '', estadounidense: '', estadounidenses: '', american: '', washington: '',
  apagon: 'blackout', apagones: 'blackout', espacio: 'airspace', aereo: '', embajada: 'embassy', sanciones: 'sanctions',
};
const keyWords = (t) =>
  new Set(
    String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(' ')
      .map((w) => (w in SAME ? SAME[w] : w))
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );

// items newest first. Returns [{ lead, items, outlets, official, confirmed, ts, first }]
// A headline joins a story when it shares two or more key words with the story's newest headline and
// those are at least 60% of the shorter headline's key words. The rules for the level read these stories.
export const stories = (items) => group(items, false);

// The same list grouped more loosely, for showing: the timeline, the marks on the chart and the lists
// of reports. Each outlet words its headline differently, so the strict grouping above ran "warship
// spotted off Cuba" as five stories. Here a headline also joins when it shares three or more key words,
// at least two of them not in WEAK, making up 40% or more of the shorter headline, and it was published
// within 24 hours of the newest headline of the group. The rules do not read these groups, so a looser
// match cannot confirm anything or raise the level.
export const events = (items) => group(items, true);

// Words that turn up in headlines about quite different events, so sharing them says little.
const WEAK = new Set('trump military strike invasion against contra tension tensions tensiones fears fear temor temores mientras aumenta presion pressure mas esta action operation regime regimen government gobierno president presidente diaz canel island isla warn warns amenazas threat threats'.split(' '));

function group(items, loose) {
  const out = [];
  for (const it of items) {
    const w = keyWords(it.title);
    const t = Date.parse(it.ts);
    const hit = out.find((c) => {
      let same = 0;
      let strong = 0;
      for (const x of w) {
        if (!c.w.has(x)) continue;
        same++;
        if (!WEAK.has(x)) strong++;
      }
      const share = same / Math.min(w.size, c.w.size);
      return (same >= 2 && share >= 0.6) || (loose && same >= 3 && strong >= 2 && share >= 0.4 && c.newest - t < 24 * H);
    });
    if (hit) hit.items.push(it);
    else out.push({ w, items: [it], newest: t });
  }
  return out.map((c) => {
    // State media repeating itself is not corroboration, so it does not count toward the outlet total.
    const outlets = [...new Set(c.items.filter((i) => i.lane !== 'state').map((i) => i.sourceName))];
    const official = c.items.some((i) => i.lane === 'official');
    const lead = c.items.find((i) => i.lang === 'en') || c.items[0];
    const times = c.items.map((i) => Date.parse(i.ts));
    return { lead, items: c.items, outlets, official, confirmed: official || outlets.length >= CONFIRM_OUTLETS, ts: Math.max(...times), first: Math.min(...times) };
  });
}

// ---------- which headlines belong on an attack watch ----------

const TOPIC = {
  military: /\b(warships?|buques? de guerra|destroyers?|destructor(es)?|aircraft carrier|portaaviones|navy|armada|marines?|pentagon|pent[aá]gono|southcom|comando sur|air ?strikes?|strikes?|ataques?|bombard\w*|bombing|invasi[oó]n|invasion|invade\w*|troops|tropas|missiles?|misil(es)?|drones?|military (action|operation|movement|build-?up|deployment|exercise)|operaci[oó]n militar|acci[oó]n militar|movimientos? militar(es)?|despliegue|naval blockade|bloqueo naval|special operations|operaciones especiales|spy plane|avi[oó]n esp[ií]a|fighter jets?|cazas?|tankers?|guant[aá]namo)\b/i,
  airspace: /\b(airspace|espacio a[eé]reo|notam|no-fly|exclusi[oó]n a[eé]rea|faa|flights? (to|from|bound|divert\w*|rerout\w*|cancel\w*|suspend\w*)|(cancel\w*|suspend\w*|divert\w*|rerout\w*|desv[ií]\w*) (de )?(los )?(flights?|vuelos?)|vuelos? (cancel\w*|suspend\w*|desviad\w*|internacionales)|desv[ií]o de vuelos|airlines? (cancel|suspend|halt)\w*|aerol[ií]neas? (cancel|suspend)\w*)\b/i,
  official: /\b(white house|casa blanca|state department|departamento de estado|pentagon|pent[aá]gono|trump|rubio|hegseth|d[ií]az-canel|minrex|canciller|foreign minist\w+|embassy alert|travel advisory|alerta de viaje|security council|consejo de seguridad|congress|congreso|senate|senado)\b/i,
  diplomacy: /\b(diplomats?|diplom[aá]tic\w*|embassy|embajadas?|ambassador|embajador\w*|relations|relaciones|expel\w*|expuls\w*|recall\w*|withdraw\w*|retira\w*|downgrad\w*|sanctions?|sanciones|united nations|naciones unidas|\bonu\b|talks|di[aá]logo|negotiat\w*|negocia\w*|ultimatum|ultim[aá]tum)\b/i,
  inside: /\b(nationwide blackout|total blackout|apag[oó]n (general|total|nacional|masivo)|colapso .{0,20}sistema el[eé]ctrico|desconexi[oó]n total|internet (shutdown|outage|blackout|cut)|corte de internet|sin internet|mobili[sz]ation|movilizaci[oó]n|martial law|ley marcial|estado de guerra|state of war|curfew|toque de queda|air raid|sirens?|sirenas?|alerta m[aá]xima|maximum alert|combat readiness|disposici[oó]n combativa|civil defen[cs]e|defensa civil|evacuat\w*|evacuaci[oó]n|protests?|protestas?|shelters?|refugios?)\b/i,
};
export const TOPIC_NAME = { military: tr('Military'), airspace: tr('Airspace'), official: tr('Official'), diplomacy: tr('Diplomacy'), inside: tr('Inside Cuba') };

export function topicsOf(item) {
  const text = `${item.title} ${item.summary || ''}`;
  return Object.keys(TOPIC).filter((k) => TOPIC[k].test(text));
}

// Items that can form a story. The collector publishes only these, so the page does not download the rest.
export const countsAsPress = (i) => i.lane !== 'rumor' && i.lane !== 'accounts' && i.major !== false;

// Rule added: official sites publish everything a ministry does, most of it nothing to do with an
// attack. An item from an official source counts only when its headline has four or more words and
// names the United States, an attack, or a step in Cuba's defence. Before this, a foreign ministry note
// about a debate in Pakistan entered the timeline as an official event and set "Officials" to unusual.
const NAMES_US = /\b(united states|u\.s\.a?|usa|ee\.? ?uu|estados unidos|washington|americans?|norteamerican\w*|estadounidenses?|yanquis?|trump|rubio|hegseth|white house|casa blanca|pentagon|pent[aá]gono|southcom|comando sur|imperialis\w*|blockade|bloqueo|guant[aá]namo)\b/i;
const ATTACK_OR_DEFENCE = /\b(attack\w*|aggression|agresi[oó]n|intervention|intervenci[oó]n|war|guerra|threat\w*|amenaza\w*|defen[cs]e|defensa|sovereignty|soberan[ií]a|alerts?|alertas?|evacuat\w*|evacuaci[oó]n|leave cuba|do not travel)\b/i;
export function officialBears(item) {
  const title = String(item.title || '').trim();
  if (title.split(/\s+/).length < 4) return false;
  return NAMES_US.test(title) || /\bUS\b/.test(title) || ATTACK_OR_DEFENCE.test(title) || TOPIC.military.test(title);
}
const bears = (i) => i.lane !== 'official' || officialBears(i);

// Press and official items from the past two days that bear on the question, grouped into stories for
// the rules and into events for showing. The page asks again on every aircraft update, and grouping is
// the slow part. The answer depends only on the list and on which items are under two days old, so it
// is kept until the caller passes another list or the oldest item in it passes two days.
let kept = { items: null, from: 0, until: 0, list: [], shown: [] };
function relevant(items, now) {
  if (items === kept.items && now >= kept.from && now < kept.until) return kept;
  const press = items
    .filter((i) => countsAsPress(i) && bears(i) && now - Date.parse(i.ts) < 48 * H)
    .map((i) => ({ ...i, topics: topicsOf(i) }))
    .filter((i) => i.topics.length)
    .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
  const withTopics = (s) => ({ ...s, topics: [...new Set(s.items.flatMap((i) => i.topics))] });
  const oldest = press.length ? Date.parse(press[press.length - 1].ts) : Infinity;
  kept = { items, from: now, until: oldest + 48 * H, list: stories(press).map(withTopics), shown: events(press).map(withTopics) };
  return kept;
}
export const relevantStories = (items, now) => relevant(items, now).list;
export const relevantEvents = (items, now) => relevant(items, now).shown;

// ---------- patterns the rules look for ----------

const hedged = /\b(fears?|could|may|might|would|if|si|whether|possible|posible|podr[ií]an?|temor\w*|rumou?rs?|rumores|plans?|planea\w*|weigh\w*|consider\w*|threat\w*|amenaza\w*|warns?|advierte\w*|ready|prepar\w*|simulacro|drill|exercise|ejercicio|un (posible |eventual )?ataque|una (posible |eventual )?(agresi[oó]n|invasi[oó]n)|pasar[ií]a|qu[eé] pasa si|en caso de|eventual(es)?|hipot[eé]tic\w*|hypothetical|escenarios?|scenarios?|what if)\b/i;
const PAT = {
  underway: /\b(strikes? (hit|hits|begin|begins|began|under ?way)|launch(es|ed) (air ?)?strikes|begins? (bombing|the invasion|strikes|its attack)|began (bombing|the invasion|strikes|its attack)|has (struck|attacked|invaded|bombed)|(us|u\.s\.|american) (forces|troops|jets|warplanes|missiles) (strike|hit|bomb|attack|land)\w*|troops land(ed)?|explosions? (rock|hit|heard in)\w*|bombarde(a|an|aron|ó) |ataca(n|ron)? (a )?cuba|comenz[oó] (la invasi[oó]n|el ataque|el bombardeo)|inici[oó] (la invasi[oó]n|el ataque|el bombardeo)|desembarc(an|aron|ó))\b/i,
  ships: /\b(warships?|buques? de guerra|destroyers?|destructor(es)?|aircraft carrier|portaaviones|navy ship|strike group|grupo de ataque|amphibious|anfibio)\b/i,
  airClosed: /\b(airspace (is |was |has been )?(closed|shut)|clos(es|ed|ing) (its |the |cuban |cuba'?s? |cuba )?airspace|cierra (su |el )?espacio a[eé]reo|cierre del espacio a[eé]reo|no-fly zone|zona de exclusi[oó]n a[eé]rea|all flights (to cuba )?(cancel|suspend)\w*|suspend(s|ed) all flights)\b/i,
  leave: /\b(ordered departure|orders? (all )?(americans|citizens|staff|personnel|diplomats) to leave|leave (cuba )?immediately|do not travel|level 4|salgan (de cuba )?de inmediato|ultimatum|ultim[aá]tum|declar(es|ed|a|ó) (war|la guerra)|estado de guerra|state of war)\b/i,
  embassyShut: /\b(embassy (closes|closed|closing|evacuat\w*|suspends? operations)|cierra (su |la )?embajada|evac[uú]a\w* (su |la )?embajada|breaks? (off )?(diplomatic )?relations|severs? (diplomatic )?(ties|relations)|rompe (las )?relaciones)\b/i,
  diploMove: /\b(withdraw\w*|pulls?|pulled|retira\w*|downgrad\w*|expel\w*|expuls\w*|recall\w*|security council|consejo de seguridad|emergency (meeting|session)|sesi[oó]n de emergencia|sanctions?|sanciones)\b/i,
  mobilise: /\b(general mobili[sz]ation|movilizaci[oó]n general|martial law|ley marcial|estado de guerra|state of war)\b/i,
  blackout: /\b(nationwide blackout|total blackout|apag[oó]n (general|total|nacional|masivo)|colapso .{0,20}sistema el[eé]ctrico|desconexi[oó]n total)\b/i,
  alertInside: /\b(alerta m[aá]xima|maximum alert|combat readiness|disposici[oó]n combativa|air raid|sirens?|sirenas?|mobili[sz]\w+|moviliza\w+|curfew|toque de queda|evacuat\w*|evacuaci[oó]n|shelters?|refugios?)\b/i,
};
// The United States as the subject of a verb of attack, with Cuba or the strikes as its object:
// "US strikes Cuba", "U.S. launches airstrikes on Cuba", "Trump ataca a Cuba", "EEUU bombardea La Habana".
const US = "(?:us|u\\.s\\.|united states|american?s?|trump|pentagon|ee\\.? ?uu\\.?|estados unidos|washington)";
const STRUCK = new RegExp(`(?<![a-záéíóúñ])${US}(?![a-záéíóúñ])[^.;:?]{0,18}?(?<![a-záéíóúñ])(?:launch(?:es|ed)|strikes|struck|attacks|attacked|bombs|bombed|hits|invades|invaded|ataca|atac[oó]|bombardea|bombarde[oó]|lanza|lanz[oó]|invade|invadi[oó])(?![a-záéíóúñ])[^.;:?]{0,45}?(?<![a-záéíóúñ])(?:cuba|havana|la habana|air ?strikes?|strikes?|ataques?|bombardeos?|misiles|missiles)(?![a-záéíóúñ])`, 'i');
// The attack spoken of as something that has happened: "after the attack", "condena el ataque de EEUU",
// "the US strikes on Cuba", "ataque de EE.UU. a Cuba".
const AFTERMATH = new RegExp(`(?<![a-záéíóúñ])(?:(?:after|following|tras|luego de|despu[eé]s de)(?: the| el| los| la)? (?:us |u\\.s\\. )?(?:attack|air ?strikes?|strikes?|bombing|ataques?|bombardeos?|agresi[oó]n)|(?:condemns?|denounces?|condena\\w*|repudi\\w*|rechaz\\w*)[^.;:?]{0,40}(?:attack|air ?strikes?|strikes|agresi[oó]n|ataques?)[^.;:?]{0,30}(?:cuba|la isla)|the ${US} (?:military |air ?)?(?:strikes?|attack|air ?strikes?|bombing) (?:on|against|in) cuba|(?:el |los |del |al )(?:ataques?|bombardeos?)(?: militar(?:es)?| a[eé]reos?)? (?:de |a |contra |en |sobre )(?:${US}|cuba|la habana))(?![a-záéíóúñ])`, 'i');
// Attack words used of something other than force: "US hits Cuba with new sanctions".
const NOT_FORCE = /\b(sanctions?|sanciones|tariffs?|aranceles|polic(y|ies)|pol[ií]ticas?|critic\w*|verbal\w*|cyber\w*|cibern\w*)\b/i;
// Does a headline say the attack has happened? Speculation before the statement rules it out
// ("Trump weighs strikes on Cuba"), speculation after it does not ("US launches airstrikes on Cuba,
// after threatening the island for months"). A question never counts.
export function saysAttack(title) {
  const t = String(title || '');
  if (/[?¿]/.test(t) || NOT_FORCE.test(t)) return false;
  const m = STRUCK.exec(t);
  if (m && !hedged.test(t.slice(0, m.index + m[0].length))) return true;
  return (PAT.underway.test(t) || AFTERMATH.test(t)) && !hedged.test(t);
}

const textOf = (s) => s.items.map((i) => i.title).join(' · ');
const within = (s, now, hours) => now - s.ts < hours * H;
// In Spanish a headline is shown as its source wrote it, and one in English is flagged (en) so the page can mark it.
const evidence = (s) => ({ title: asWritten(s.lead), url: s.lead.url, ts: new Date(s.first).toISOString(), outlets: s.outlets.slice(0, 6), official: s.official, ...(inEnglish(s.lead) ? { en: true } : null) });
// Alarm-level evidence must be confirmed (three outlets or an official source).
// Changed-level evidence needs two outlets, so a story does not blink in and out as coverage shifts.
const pick = (list, test, now, hours) => list.filter((s) => s.confirmed && within(s, now, hours) && test(s));
const pick2 = (list, test, now, hours) => list.filter((s) => (s.confirmed || s.outlets.length >= 2) && within(s, now, hours) && test(s));
const ago = (ts, now) => {
  const m = Math.max(0, Math.round((now - ts) / 60000));
  const age = m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`;
  return trf('ago', `${age} ago`, age);
};
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
// A headline used as a sentence: without the full stop or question mark some outlets put at the end.
const asSentence = (title) => `${String(title).trim().replace(/[.\s]+$/, '')}.`;

// Percentages read the same everywhere on the page: one decimal below 10, whole numbers from 10 up.
export const pct = (v) => `${v < 10 ? Math.round(v * 10) / 10 : Math.round(v)}%`;

// A date as "7 May 2025". Sources that give a day with no time arrive as midnight UTC, and those are
// printed as that day. Printing them in Havana time moved them to the evening before.
// The year is left off a date within about ten months of now.
const dayFormat = (timeZone, year) => new Intl.DateTimeFormat(LOCALE, { timeZone, day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
const DAYS = { UTC: [dayFormat('UTC', false), dayFormat('UTC', true)], Havana: [dayFormat('America/Havana', false), dayFormat('America/Havana', true)] };
export const dateOf = (ts, now) => {
  const t = new Date(ts);
  const zone = /T00:00:00(\.000)?Z$/.test(t.toISOString()) ? DAYS.UTC : DAYS.Havana;
  return zone[Math.abs(now - t) > 300 * 24 * H ? 1 : 0].format(t);
};

// Flights are shown by airline name, not by the three-letter code in their callsign: "American 2699".
const AIRLINES = { AAL: 'American', DAL: 'Delta', UAL: 'United', JBU: 'JetBlue', SWA: 'Southwest', NKS: 'Spirit', FFT: 'Frontier', AAY: 'Allegiant', WAL: 'World Atlantic', GTI: 'Atlas Air', EAL: 'Eastern', SCX: 'Sun Country', ASA: 'Alaska', GXA: 'GlobalX', SWQ: 'Swift Air', XLE: 'iAero' };
export const flightName = (call) => {
  const m = /^([A-Z]{3})(\d+[A-Z]?)$/.exec(String(call || '').trim());
  return m && AIRLINES[m[1]] ? `${AIRLINES[m[1]]} ${m[2]}` : String(call || '');
};

// A baseline needs a day of samples. Until then the rules that compare with "normal" stay silent.
function baseline(history, key, now) {
  const xs = (history || []).filter((h) => now - h.t < 7 * 24 * H && now - h.t > H && Number.isFinite(h[key]));
  if (xs.length < 8 || now - Math.min(...xs.map((h) => h.t)) < 24 * H) return null;
  return { value: median(xs.map((h) => h[key])), samples: xs.length, since: Math.min(...xs.map((h) => h.t)) };
}

// ---------- the six warning signs that decide the level ----------
// Each returns { id, name, state: 'normal' | 'changed' | 'alarm' | 'unknown', head, line, notes[], evidence[] }.
// head is a few words for a tile. line is one or two sentences, the first naming what set the state.
// first is the opening sentence of line, used as the reason at the top of the page when no report stands behind it.
// sub is the one sentence shown on the closed tile, and rest the sentences of line it leaves out.
// fresh is true while there is no usual day to compare with yet: the page then shows a state of
// 'normal' as "Too new to judge". It does not enter the level.
function say(out, sentences, sub) {
  const said = sentences.filter(Boolean);
  out.line = said.join(' ');
  out.first = said[0] || '';
  out.sub = sub || '';
  out.rest = said.filter((x) => x !== out.sub);
  return out;
}

const GUANTANAMO = { lat: 19.906, lon: -75.207 };
const nmBetween = (a, b) => {
  const x = ((b.lon - a.lon) * Math.PI) / 180 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  const y = ((b.lat - a.lat) * Math.PI) / 180;
  return Math.sqrt(x * x + y * y) * 3440.065;
};

// Tanker counts by day. Returns null until there is something to say.
// surge: { today, days: [{ d, runs, tanker, airlift, watch }] } from the collector.
export function tankerSurge(surge) {
  const days = surge?.days || [];
  const today = days.find((d) => d.d === surge.today);
  if (!today) return null;
  // A normal day needs seven earlier days that were each counted through most of the day.
  const earlier = days.filter((d) => d.d !== surge.today && d.runs >= 100).map((d) => d.tanker);
  const usual = earlier.length >= 7 ? median(earlier) : null;
  const high = today.tanker >= 10 || (usual != null && today.tanker >= 6 && today.tanker >= usual * 3);
  return { today: today.tanker, airlift: today.airlift, usual, high };
}

// Carriers and amphibious assault ships that the weekly Navy tracker names in waters next to Cuba.
const BIG_HULL = /^(CVN|LHD|LHA)-/;
const CLOSE_WATER = /Caribbean|Cuba|Guant|Gulf of (America|Mexico)|Florida|Key West|Puerto Rico|Haiti|Bahamas|Jamaica/i;
export function fleetNear(fleet, now) {
  const post = fleet?.posts?.[0];
  if (!post || now - Date.parse(post.date) > 10 * 24 * H) return null;
  return { post, big: (post.ships || []).filter((x) => BIG_HULL.test(x.hull) && CLOSE_WATER.test(x.region)) };
}

// Where each kind of aircraft lives. One seen within 15 nautical miles of its home base is flying
// from home, not gathering near Cuba, so the page says where it is and does not call it "near Cuba".
// This changes wording only. The counts the rules compare with a usual day still include it, because
// the usual day was counted the same way.
const HOME = [{ kinds: ['tanker'], site: 'MacDill Air Force Base', town: 'Tampa' }];
export function homeBase(a) {
  if (a?.lat == null) return null;
  const kind = roleKind(a.type);
  for (const hb of HOME) {
    const site = hb.kinds.includes(kind) && SITES.find((x) => x.n === hb.site);
    if (site && nmBetween(a, site) <= 15) return { name: site.n, town: hb.town };
  }
  return null;
}

function posture({ aircraft, list, history, surge, fleet, now }) {
  const ev = pick2(list, (s) => PAT.ships.test(textOf(s)) && !PAT.underway.test(textOf(s)), now, 24);
  const out = { id: 'posture', name: tr('US military posture'), evidence: ev.slice(0, 4).map(evidence), notes: [] };
  const tank = tankerSurge(surge);
  const ships = fleetNear(fleet, now);
  const reported = ev.length ? tr('Outlets reported warship movement in the past day.') : '';
  if (!aircraft?.ok) {
    out.state = ev.length || tank?.high || ships?.big.length ? 'changed' : 'unknown';
    out.head = ev.length ? tr('US warship movement reported') : tr('No aircraft data right now');
    return say(out, [reported, tr('No aircraft data right now.')], tr('No aircraft data right now.'));
  }
  const mil = aircraft.list.filter((a) => a.cls === 'mil');
  // Aircraft flying into the US base at Guantánamo Bay are inside Cuban airspace by geography, not by intent.
  const inside = mil.filter((a) => a.over && nmBetween(a, GUANTANAMO) > 15);
  const combatNear = mil.filter((a) => roleKind(a.type) === 'combat' && a.coastNm != null && a.coastNm < 100);
  const eyesNear = mil.filter((a) => ['surveillance', 'tanker'].includes(roleKind(a.type)) && a.coastNm != null && a.coastNm < 150);
  const base = baseline(history, 'mil', now);
  const surge_ = base && base.value >= 2 && mil.length >= 8 && mil.length >= base.value * 1.5;

  out.state = inside.length || combatNear.length >= 4 ? 'alarm' : eyesNear.length || surge_ || ev.length || tank?.high || ships?.big.length ? 'changed' : 'normal';
  // "As usual" would claim more than the page knows until it has a day of counts to compare with.
  out.fresh = !base;

  // The first sentence names what set the state. The second says what is in the air and where.
  const names = ships?.big.length ? ships.big.map((x) => x.name).join(', ') : '';
  const [head, why] = inside.length
    ? [trf('insideHead', `${plural(inside.length, 'US military aircraft', 'US military aircraft')} inside Cuban airspace`, inside.length), trf('insideWhy', `${plural(inside.length, 'US military aircraft is', 'US military aircraft are')} inside Cuban airspace, away from the US base at Guantánamo Bay.`, inside.length)]
    : combatNear.length >= 4
      ? [trf('combatHead', `${combatNear.length} US combat aircraft near Cuba`, combatNear.length), trf('combatWhy', `${combatNear.length} US combat aircraft are within 100 nautical miles of the Cuban coast.`, combatNear.length)]
      : ev.length
        ? [tr('US warship movement reported'), reported]
        : eyesNear.length
          ? [trf('eyesHead', `${plural(eyesNear.length, 'US surveillance or tanker aircraft', 'US surveillance or tanker aircraft')} near Cuba`, eyesNear.length), trf('eyesWhy', `${plural(eyesNear.length, 'US surveillance or tanker aircraft is', 'US surveillance or tanker aircraft are')} within 150 nautical miles of the Cuban coast.`, eyesNear.length)]
          : tank?.high
            ? [trf('surgeHead', `${tank.today} tankers today, a surge`, tank.today), trf('surgeWhy', `${tank.today} US tankers were seen between Florida and the southern Caribbean today, which counts as a surge.`, tank.today)]
            : ships?.big.length
              ? [trf('shipsInRegion', `${names} in the ${ships.big[0].region}`, names, ships.big[0].region), trf('trackerNames', `The weekly Navy tracker names ${names} in the ${ships.big[0].region}.`, names, ships.big[0].region)]
              : surge_
                ? [trf('manyHead', `${mil.length} US military aircraft in view`, mil.length), trf('manyWhy', `${mil.length} US military aircraft are in view, against a usual ${base.value}.`, mil.length, base.value)]
                : [tr('No US forces seen near Cuba'), ''];
  const home = mil.map(homeBase).filter(Boolean);
  const away = mil.length - home.length;
  const airEnglish = !mil.length
    ? 'No US military aircraft in view between Florida and Jamaica.'
    : !home.length
      ? `${plural(mil.length, 'US military aircraft is', 'US military aircraft are')} in view between Florida and Jamaica.`
      : !away
        ? home.length === 1
          ? `1 US military aircraft is in view, at its home base, ${home[0].name} in ${home[0].town}, not near Cuba.`
          : `${home.length} US military aircraft are in view, all at their home base, ${home[0].name} in ${home[0].town}, not near Cuba.`
        : home.length === 1
          ? `${plural(away, 'US military aircraft is', 'US military aircraft are')} in view between Florida and Jamaica, and 1 more at its home base, ${home[0].name} in ${home[0].town}.`
          : `${plural(away, 'US military aircraft is', 'US military aircraft are')} in view between Florida and Jamaica, and ${home.length} more at their home base, ${home[0].name} in ${home[0].town}.`;
  const air = trf('inViewNow', airEnglish, away, home.length, home[0] ? trv(home[0].name) : '', home[0]?.town);
  out.head = head;
  say(out, [why, air], air);
  if (inside.length) out.notes.push(trf('insideCalls', `Inside Cuban airspace: ${inside.map((a) => a.call).join(', ')}.`, inside.map((a) => a.call).join(', ')));
  if (eyesNear.length) out.notes.push(trf('eyesCalls', `Within 150 nautical miles of the coast: ${eyesNear.map((a) => `${a.call} (${a.type})`).join(', ')}.`, eyesNear.map((a) => `${a.call} (${a.type})`).join(', ')));
  if (base) out.notes.push(trf('usualCount', `Usual count of military aircraft over the past ${Math.round((now - base.since) / (24 * H))} days: ${base.value}.`, Math.round((now - base.since) / (24 * H)), base.value));
  if (ships?.big.length && head.indexOf(names) !== 0) out.notes.push(trf('trackerNames', `The weekly Navy tracker names ${names} in the ${ships.big[0].region}.`, names, ships.big[0].region));
  return out;
}

// US airline flights into Cuba, as the collector recognises them. stopped is true when they used to
// come at least twice a day and none has been seen heading in for 24 hours, with the watch running
// through most of those hours (coverage24 counts its readings, of a possible 288).
export function cubaFlightsReading(cf, now) {
  if (!cf?.days?.length) return null;
  const inbound = (cf.flights || []).filter((f) => f.dir === 'to');
  const havana = inbound.filter((f) => f.airport === 'Havana' && f.airline === 'American Airlines');
  const full = cf.days.filter((d) => d.d !== cf.today && d.runs >= 200);
  const usual = full.length >= 3 ? median(full.map((d) => d.american + d.other)) : null;
  const usualHavana = full.length >= 3 ? median(full.map((d) => d.havana || 0)) : null;
  const today = cf.days.find((d) => d.d === cf.today) || { american: 0, other: 0, out: 0, havana: 0 };
  const quiet = !inbound.some((f) => now - Date.parse(f.at) < 24 * H) && !(cf.active || []).some((a) => a.dir === 'to');
  const missing = (cf.schedule || []).filter((x) => x.status === 'missing');
  return { last: inbound[0] || null, lastHavana: havana[0] || null, usual, usualHavana, today, missing, stopped: usual != null && usual >= 2 && quiet && (cf.coverage24 || 0) >= 200, inAir: cf.active || [] };
}

// A place as the FAA writes it, "WEST PALM BEACH, FL", in ordinary words.
export const faaPlace = (where) =>
  String(where || '').split(',').slice(0, 2).join(',').replace(/\b([A-Z])([A-Z]{2,})\b/g, (m, c1, c2) => c1 + c2.toLowerCase()).replace(/\bFL\b/, 'Florida').replace(/\bPR\b/, 'Puerto Rico').trim();

// What the FAA (Federal Aviation Administration) has in force. Returns evidence rows in the same shape
// as news stories, marked official, so they show under the warning sign and at the top of the page.
//
// Rule added: reroutes that give "special operations" as their reason are not counted while a VIP
// flight restriction is in force in Florida. The FAA uses the same words when it clears airspace for
// presidential travel, and at Christmas 2026 nine such reroutes around Palm Beach, most of them for
// private jets, were one of three reasons the level read Elevated. reroutes says how many are in force
// either way, and vip lists the restrictions that set them aside.
export function faaReading(faa, now) {
  if (!faa) return { special: [], cuba: [], prohibition: false, reroutes: 0, vip: [] };
  // The FAA's own words stay in English. In Spanish the row says so, to get the mark.
  const row = (title, url, ts, theirs) => ({ lead: theirs && ES ? { title, url, lang: 'en' } : { title, url }, first: ts ? Date.parse(ts) : now, ts: ts ? Date.parse(ts) : now, outlets: ['FAA'], official: true });
  const live = (faa.advisories || []).filter((a) => a.cause === 'special' && (!a.ends || Date.parse(a.ends) > now));
  const vip = (faa.tfrs || []).filter((t) => t.type === 'vip' && /,\s*(FL|Florida)\b/i.test(t.where || ''));
  // One line for all of them: the count is the news, not each route.
  const special = live.length && !vip.length
    ? [row(trf('faaReroutes', `FAA (Federal Aviation Administration) has ${live.length === 1 ? 'a flight reroute' : `${live.length} flight reroutes`} in force around Florida for "special operations"`, live.length), 'https://www.fly.faa.gov/adv/advADB', live.map((a) => a.sent).sort().pop())]
    : [];
  special.count = special.length ? live.length : 0;
  const named = faa.kicz?.cuba || [];
  const cuba = named.map((k) => row(k.title, k.url, k.firstSeen, true));
  return { special, cuba, prohibition: named.some((k) => /prohibit/i.test(k.title)), reroutes: live.length, vip };
}

function airspace({ aircraft, list, history, faa, cubaFlights, now }) {
  const closed = pick(list, (s) => PAT.airClosed.test(textOf(s)) && !hedged.test(s.lead.title), now, 24);
  const moves = pick2(list, (s) => s.topics.includes('airspace'), now, 24);
  const f = faaReading(faa, now);
  const out = { id: 'airspace', name: tr('Airspace'), evidence: [...f.cuba, ...f.special.slice(0, 2), ...new Set([...closed, ...moves])].slice(0, 5).map(evidence), notes: [] };
  const civil = aircraft?.ok ? aircraft.list.filter((a) => a.cls !== 'mil' && a.over).length : null;
  const base = baseline(history, 'civilOver', now);
  const ratio = civil != null && base && base.value >= 8 ? civil / base.value : null;
  const us = cubaFlightsReading(cubaFlights, now);
  const notice = f.special.length || f.cuba.length || us?.stopped || us?.missing.length >= 2;
  out.state = closed.length || f.prohibition || (ratio != null && ratio < 0.3) ? 'alarm' : moves.length || notice || (ratio != null && ratio < 0.6) ? 'changed' : civil == null && !moves.length ? 'unknown' : 'normal';
  out.fresh = !base;

  const share = ratio != null ? Math.round(ratio * 100) : null;
  const traffic = civil == null
    ? tr('No aircraft data right now.')
    : share != null
      ? trf('civilOver', `${plural(civil, 'civil aircraft is', 'civil aircraft are')} over Cuba now, ${share}% of the usual ${base.value}.`, civil, share, base.value)
      : trf('civilOver', `${plural(civil, 'civil aircraft is', 'civil aircraft are')} over Cuba now.`, civil);
  const reroutes = f.reroutes === 1 ? 'a flight reroute' : `${f.reroutes} flight reroutes`;
  // The first sentence names what set the state.
  const [head, why] = closed.length
    ? [tr('Airspace closure reported'), tr('Outlets report a closure of airspace or a halt to flights.')]
    : f.prohibition
      ? [tr('US notice prohibits flights over Cuba'), tr('A US security notice to airlines prohibits flights in Cuban airspace.')]
      : share != null && share < 30
        ? [trf('trafficShare', `Air traffic over Cuba at ${share}% of usual`, share), '']
        : f.cuba.length
          ? [tr('A US security notice names Cuba'), trf('noticesNameCuba', `${plural(f.cuba.length, 'US security notice to airlines names', 'US security notices to airlines name')} Cuba.`, f.cuba.length)]
          : us?.stopped
            ? [tr('No US airline flight into Cuba for 24 hours'), trf('flightsStopped', `No US airline flight has been seen heading into Cuba for 24 hours. The usual number is ${us.usual} a day.`, us.usual)]
            : us?.missing.length >= 2
              ? [trf('flightsMissingHead', `${us.missing.length} regular Havana flights missing today`, us.missing.length), trf('flightsMissing', `${us.missing.length} regular flights to Havana have not appeared today: ${us.missing.map((x) => flightName(x.call)).join(', ')}.`, us.missing.length, us.missing.map((x) => flightName(x.call)).join(', '))]
              : f.special.length
                ? [trf('reroutesSpecial', `${f.reroutes === 1 ? '1 flight reroute' : reroutes} for "special operations"`, f.reroutes), trf('faaHasReroutes', `The FAA (Federal Aviation Administration) has ${reroutes} in force around Florida for "special operations".`, f.reroutes, 'around')]
                : moves.length
                  ? [tr('Flight changes reported'), asSentence(headline(moves[0].lead))]
                  : share != null && share < 60
                    ? [trf('trafficShare', `Air traffic over Cuba at ${share}% of usual`, share), '']
                    : [f.reroutes && f.vip.length ? trf('reroutesNotCounted', `${f.reroutes === 1 ? '1 flight reroute' : reroutes} in Florida, not counted`, f.reroutes) : civil == null ? tr('No aircraft data right now') : tr('Nothing unusual in the air'), ''];
  // Reroutes set aside by the rule in faaReading are still named, with the reason they do not count.
  const setAside = f.reroutes && f.vip.length
    ? [
        trf('faaHasReroutes', `The FAA (Federal Aviation Administration) has ${reroutes} in force in Florida for "special operations".`, f.reroutes, 'in'),
        trf('vipSetsAside', `A VIP travel restriction is in force at ${faaPlace(f.vip[0].where)}, so the reroutes are not counted.`, faaPlace(f.vip[0].where)),
        tr('That is the kind of restriction set up when the president travels.'),
      ]
    : [];
  out.head = head;
  say(out, [why, ...setAside, traffic], why || setAside[1] || traffic);
  if (share != null && share < 60) out.notes.push(tr('Traffic thinning out is an early sign that airlines are avoiding the area.'));
  if (us?.missing.length === 1) out.notes.push(trf('flightsMissing', `One regular flight to Havana has not appeared today: ${flightName(us.missing[0].call)}.`, 1, flightName(us.missing[0].call)));
  if (!us?.stopped && us?.last) out.notes.push(trf('lastFlightIn', `Last US airline flight seen heading into Cuba: ${flightName(us.last.call)} to ${us.last.airport}, ${ago(Date.parse(us.last.at), now)}.`, flightName(us.last.call), us.last.airport, ago(Date.parse(us.last.at), now)));
  if (!f.cuba.length && faa?.parts?.kicz === true) out.notes.push(tr('No US security notice to airlines names Cuba.'));
  return out;
}

function official({ list, items, travel, now }) {
  // Official sites are held to the same test here as in the timeline: see officialBears.
  const direct = items.filter((i) => (i.lane === 'official' || i.lane === 'accounts') && bears(i) && now - Date.parse(i.ts) < 48 * H);
  const hard = [...direct.filter((i) => PAT.leave.test(i.title)).map((i) => ({ lead: i, first: Date.parse(i.ts), outlets: [i.sourceName], official: true })), ...pick(list, (s) => PAT.leave.test(textOf(s)) && !hedged.test(s.lead.title), now, 48)];
  const said = pick2(list, (s) => s.topics.includes('official'), now, 24);
  const out = { id: 'official', name: tr('Official words'), evidence: [...hard, ...said].slice(0, 4).map(evidence), notes: [] };
  const level = travel?.level || null;
  const latest = direct.find((i) => now - Date.parse(i.ts) < 24 * H);
  out.state = hard.length || level === 4 || travel?.departure === 'ordered' ? 'alarm' : said.length || level === 3 || travel?.departure || latest ? 'changed' : 'normal';
  const [head, why] = hard.length
    ? [tr('Order or call to leave Cuba reported'), asSentence(headline(hard[0].lead))]
    : level === 4
      ? [tr('US travel advice: do not travel'), tr('The US travel advisory for Cuba is at level 4 of 4, "do not travel".')]
      : travel?.departure === 'ordered'
        ? [tr('US embassy departure ordered'), tr('The US travel advisory says the departure of embassy staff is ordered.')]
        : said.length
          ? [trf('statementsInNews', said.length === 1 ? '1 official statement in the news' : `${said.length} official statements in the news`, said.length), asSentence(headline(said[0].lead))]
          : travel?.departure
            ? [tr('US embassy departure authorized'), tr('The US travel advisory says the departure of embassy staff is authorized.')]
            : level === 3
              ? [tr('US travel advice at level 3 of 4'), tr('The US travel advisory for Cuba is at level 3 of 4, "reconsider travel".')]
              : latest
                ? [tr('New statement from an official source'), asSentence(`${latest.sourceName}: ${headline(latest)}`)]
                : [tr('No new official statement'), tr('No new official statement in the past day.')];
  const recent = travel?.changed && now - Date.parse(travel.changed) < 7 * 24 * H;
  const advice = !level
    ? tr('US travel advisory level not read.')
    : level === 4 || level === 3
      ? ''
      : recent
        ? trf('advisoryChangedTo', `The US travel advisory changed on ${dateOf(travel.changed, now)} and is at level ${level} of 4.`, dateOf(travel.changed, now), level)
        : trf('advisoryUnchanged', `US travel advice is unchanged at level ${level} of 4.`, level);
  out.head = head;
  say(out, [why, advice], why);
  if (level && travel.changed) out.notes.push(trf('advisoryChanged', `The US travel advisory was last changed on ${dateOf(travel.changed, now)}. Level 4 means "do not travel".`, dateOf(travel.changed, now)));
  // Statements straight from officials and their accounts, shown in full under the warning sign.
  out.posts = direct.slice(0, 8).map((i) => ({ who: i.sourceName, text: asWritten(i), url: i.url, ts: i.ts, x: i.lane === 'accounts', ...(inEnglish(i) ? { en: true } : null) }));
  return out;
}

function diplomacy({ list, advisories, travel, now }) {
  const shut = pick(list, (s) => PAT.embassyShut.test(textOf(s)) && !hedged.test(s.lead.title), now, 48);
  const moves = pick2(list, (s) => s.topics.includes('diplomacy') && PAT.diploMove.test(textOf(s)), now, 48);
  const out = { id: 'diplomacy', name: tr('Diplomacy'), evidence: [...new Set([...shut, ...moves])].slice(0, 4).map(evidence), notes: [] };
  const top = (advisories?.items || []).filter((a) => a.rank === 3);
  const fresh = top.filter((a) => a.changed && now - Date.parse(a.changed) < 72 * H);
  out.state = shut.length || fresh.length ? 'alarm' : moves.length || top.length ? 'changed' : 'normal';
  const countries = top.map((a) => a.country);
  const who = countries.join(' and ');
  const calm = advisories?.items?.length && !travel?.departure && travel?.level !== 4;
  const [head, line] = shut.length
    ? [tr('Embassy closing or break in relations reported'), asSentence(headline(shut[0].lead))]
    : fresh.length
      ? [trf('avoidAllTravel', `${who}: avoid all travel`, countries), trf('adviseAgainst', `${who} ${top.length === 1 ? 'advises' : 'advise'} against all travel to Cuba, changed in the past three days.`, countries, true)]
      : moves.length
        ? [tr('Diplomatic move reported'), asSentence(headline(moves[0].lead))]
        : top.length
          ? [trf('avoidAllTravel', `${who}: avoid all travel`, countries), trf('adviseAgainst', `${who} ${top.length === 1 ? 'advises' : 'advise'} against all travel to Cuba.`, countries, false)]
          : [calm ? tr('No government says leave') : tr('No diplomatic move reported'), tr('No confirmed diplomatic move in the past two days.')];
  out.head = head;
  return say(out, [line], line);
}

function inside({ list, internet, now }) {
  const mob = pick(list, (s) => PAT.mobilise.test(textOf(s)) && !hedged.test(s.lead.title), now, 48);
  const dark = pick2(list, (s) => PAT.blackout.test(textOf(s)), now, 24);
  const alert = pick2(list, (s) => s.topics.includes('inside') && PAT.alertInside.test(textOf(s)), now, 24);
  const out = { id: 'inside', name: tr('Inside Cuba'), evidence: [...new Set([...mob, ...dark, ...alert])].slice(0, 4).map(evidence), notes: [], chart: internet?.points || null };
  const net = internet?.latestPct ?? null;
  out.state = (net != null && net < 60) || mob.length ? 'alarm' : (net != null && net < 90) || dark.length || alert.length ? 'changed' : net == null ? 'unknown' : 'normal';
  const reading = net == null ? tr('Internet connectivity not read.') : trf('connectivityAt', `Internet connectivity is at ${net}% of normal.`, net);
  const [head, why] = mob.length
    ? [tr('Mobilisation or martial law reported'), asSentence(headline(mob[0].lead))]
    : net != null && net < 90
      ? [trf('internetAt', `Internet in Cuba at ${net}% of normal`, net), '']
      : dark.length
        ? [tr('Nationwide blackout reported'), asSentence(headline(dark[0].lead))]
        : alert.length
          ? [tr('Alert measures reported in Cuba'), asSentence(headline(alert[0].lead))]
          : [net == null ? tr('Internet reading not available') : trf('internetAt', `Internet in Cuba at ${net}% of normal`, net), ''];
  out.head = head;
  say(out, [why, reading], why);
  if (!why) out.rest = []; // the tile's headline already gives the figure
  out.notes.push(tr('A sudden nationwide loss of internet or power can come before or with an attack, or with a crackdown. Cuba also has frequent ordinary blackouts.'));
  return out;
}

// The markets watched for sharp moves and large bets: the same three the page charts.
export const watchedMarkets = (all) => chartedMarkets(all);

// Sharp moves: the largest change within any one hour, per market, over the past day.
// Returns [{ ts, from, to, delta, held, question, url }], newest first. Moves under 4 points are ignored,
// and so are spikes that reverse. held is false while a move is too new to know whether it lasts.
export function marketMoves(markets, now) {
  const out = [];
  for (const m of watchedMarkets(markets?.items || [])) {
    // A thinly traded market jumps on a single small bet, so its moves are not counted.
    if (m.volume24 != null && m.volume24 < 50000) continue;
    const raw = (m.hist?.d || []).filter((p) => now - p[0] < 24 * H);
    // Each price is replaced by the middle value of itself and its two neighbours on each side
    // (about 50 minutes), which removes one-off spikes from single odd trades.
    const pts = raw.map((p, i) => [p[0], median(raw.slice(Math.max(0, i - 2), i + 3).map((q) => q[1]))]);
    let lastEnd = 0;
    for (let i = 0; i < pts.length; i++) {
      // the point about an hour before this one
      let j = i;
      while (j > 0 && pts[i][0] - pts[j - 1][0] <= H + 60000) j--;
      const delta = pts[i][1] - pts[j][1];
      if (Math.abs(delta) < 4 || pts[j][0] < lastEnd) continue;
      // keep extending while the move is still growing, then record it once
      let k = i;
      while (k + 1 < pts.length && pts[k + 1][0] - pts[j][0] <= H + 60000 && Math.abs(pts[k + 1][1] - pts[j][1]) >= Math.abs(pts[k][1] - pts[j][1])) k++;
      lastEnd = pts[k][0];
      i = k;
      // A spike that is gone 40 minutes later is one odd trade, not a change of mind. It is left out.
      const later = pts.find((p) => p[0] >= pts[k][0] + 40 * 60000);
      const full = pts[k][1] - pts[j][1];
      if (later && (later[1] - pts[j][1]) / full < 0.5) continue;
      out.push({ ts: pts[k][0], from: pts[j][1], to: pts[k][1], delta: Math.round(full * 10) / 10, held: !!later, question: m.question, url: m.url });
    }
  }
  return out.sort((a, b) => b.ts - a.ts);
}

// The market the indicator reads, and the three the page charts: those on an attack first, then the
// rest. The collector uses the same choice to fetch and publish price histories only where they are shown.
export const attackMarket = (all) => all.find((m) => /\b(strike|invade|invasion|military (clash|action)|attack)\b/i.test(m.question)) || null;
export function chartedMarkets(all) {
  const relevant = all.filter((m) => /\b(strike|invade|invasion|military|attack|war)\b/i.test(m.question));
  return [...relevant, ...all.filter((m) => !relevant.includes(m))].slice(0, 3);
}

const money = (n) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`);

function market({ markets, moves, now }) {
  const m = attackMarket(markets?.items || []);
  const out = { id: 'market', name: tr('Market odds'), evidence: [], notes: [], market: m };
  if (!m) {
    out.state = 'unknown';
    out.head = tr('No open market on a strike found');
    return say(out, [tr('No open market on a strike found.')], '');
  }
  const c = m.change24;
  const recent = moves.filter((x) => now - x.ts < 6 * H);
  const jump = recent.reduce((best, x) => (!best || x.delta > best.delta ? x : best), null);
  out.state = m.prob >= 50 || (c != null && c >= 20) || (jump && jump.delta >= 15) ? 'alarm' : m.prob >= 15 || (c != null && Math.abs(c) >= 5) || recent.some((x) => Math.abs(x.delta) >= 5) ? 'changed' : 'normal';
  const question = String(m.question).replace(/\?\s*$/, '');
  out.head = trf('marketHead', `${pct(m.prob)}: ${question}`, pct(m.prob), question);
  say(out, [trf('bettorsPut', c ? `Bettors put "${question}" at ${pct(m.prob)}, ${c > 0 ? 'up' : 'down'} from ${pct(m.prob - c)} a day ago.` : `Bettors put "${question}" at ${pct(m.prob)}.`, question, pct(m.prob), c, c ? pct(m.prob - c) : '')], c ? trf('upFrom', `${c > 0 ? 'Up' : 'Down'} from ${pct(m.prob - c)} a day ago.`, c > 0, pct(m.prob - c)) : '');
  out.rest = []; // the tile's headline and this sentence already say it
  out.notes.push(trf('betAtPolymarket', `${money(m.volume)} has been bet on this question at Polymarket.`, m.volume));
  // The page prints whole percentages, and the rule reads the exact figure. Where rounding would put
  // the two on different sides of the 15% line, the exact figure is given.
  if (m.prob < 15 && Math.round(m.prob) >= 15) out.notes.push(trf('exactFigure', `The exact figure is ${Math.round(m.prob * 10) / 10}%, below the 15% that counts as unusual.`, Math.round(m.prob * 10) / 10));
  for (const x of recent.slice(0, 2)) out.notes.push(trf('oddsWent', `Within an hour, odds on "${x.question}" went from ${pct(x.from)} to ${pct(x.to)}.`, x.question, pct(x.from), pct(x.to)));
  return out;
}

// ---------- overall ----------

// inputs: { items, signals, travel, aircraft: { ok, list:[{cls,type,call,over,coastNm,lat,lon}] }, history, surge, cubaFlights, now }
export function assess(inputs) {
  const now = inputs.now;
  const { list, shown } = relevant(inputs.items || [], now);
  const net = inputs.signals?.internet?.series?.find((s) => s.source === 'bgp') || inputs.signals?.internet?.series?.[0] || null;
  const markets = inputs.signals?.markets;
  const moves = marketMoves(markets, now);
  const ctx = { ...inputs, list, internet: net, markets, moves, faa: inputs.signals?.faa, advisories: inputs.signals?.advisories, fleet: inputs.signals?.fleet };
  const indicators = [posture(ctx), airspace(ctx), official(ctx), diplomacy(ctx), inside(ctx), market(ctx)];

  // An attack under way: three or more separate outlets, state media aside, each saying in its own
  // headline that the attack has happened, within the past 12 hours. Coverage of one event splits into
  // many small stories, so the outlets are counted across stories.
  const said = (s) => s.items.filter((i) => saysAttack(i.title));
  const hits = list.filter((s) => within(s, now, 12) && said(s).length);
  const voices = new Set(hits.flatMap((s) => said(s).filter((i) => i.lane !== 'state').map((i) => i.sourceName)));
  const under = voices.size >= CONFIRM_OUTLETS ? hits.sort((a, b) => said(b).length - said(a).length || b.ts - a.ts) : [];
  const alarms = indicators.filter((i) => i.state === 'alarm');
  const changed = indicators.filter((i) => i.state === 'changed');
  const level = under.length ? 'underway' : alarms.length >= 2 ? 'imminent' : alarms.length >= 1 || changed.length >= 3 ? 'elevated' : 'quiet';
  const why = under.length
    ? trf('attackInProgress', `${voices.size} outlets report an attack in progress.`, voices.size)
    : alarms.length
      ? trf('atAlarm', `${plural(alarms.length, 'warning sign')} at alarm level: ${alarms.map((i) => i.name).join(', ')}.`, alarms.length, alarms.map((i) => i.name).join(', '))
      : changed.length
        ? trf('unusualSigns', `${plural(changed.length, 'warning sign is', 'warning signs are')} unusual: ${changed.map((i) => i.name).join(', ')}. None at alarm level.`, changed.length, changed.map((i) => i.name).join(', '))
        : tr('All six warning signs read as usual.');
  // stories: what the rules read. events: the same reports grouped for showing, one line per event.
  return { level, why, indicators, underway: under.slice(0, 3).map(evidence), stories: list, events: shown, moves };
}
