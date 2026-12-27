// The rules behind the page. Pure functions: the same inputs always give the same status.
// Everything here is published in plain words on the method page. Change both together.
// The sentences are written in English here. In Spanish, i18n.js swaps each for its Spanish form.

import { roleKind } from './aircraft.js';
import { ES, tr, trf, asWritten, inEnglish, headline } from './i18n.js';

export const LEVELS = [
  { id: 'quiet', name: tr('Quiet'), rule: tr('No indicator at alarm level and fewer than three changed.') },
  { id: 'elevated', name: tr('Elevated'), rule: tr('One indicator at alarm level, or three or more changed.') },
  { id: 'imminent', name: tr('Signs of imminent action'), rule: tr('Two or more indicators at alarm level.') },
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
export function stories(items) {
  const out = [];
  for (const it of items) {
    const w = keyWords(it.title);
    const hit = out.find((c) => {
      let same = 0;
      for (const x of w) if (c.w.has(x)) same++;
      return same >= 2 && same / Math.min(w.size, c.w.size) >= 0.6;
    });
    if (hit) hit.items.push(it);
    else out.push({ w, items: [it] });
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

// Press and official items from the past two days that bear on the question, grouped into stories.
// The page asks again on every aircraft update, and grouping is the slow part. The answer depends only
// on the list and on which items are under two days old, so it is kept until the caller passes another
// list or the oldest item in it passes two days.
let kept = { items: null, from: 0, until: 0, list: [] };
export function relevantStories(items, now) {
  if (items === kept.items && now >= kept.from && now < kept.until) return kept.list;
  const press = items
    .filter((i) => countsAsPress(i) && now - Date.parse(i.ts) < 48 * H)
    .map((i) => ({ ...i, topics: topicsOf(i) }))
    .filter((i) => i.topics.length)
    .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
  const list = stories(press).map((s) => ({ ...s, topics: [...new Set(s.items.flatMap((i) => i.topics))] }));
  const oldest = press.length ? Date.parse(press[press.length - 1].ts) : Infinity;
  kept = { items, from: now, until: oldest + 48 * H, list };
  return list;
}

// ---------- patterns the rules look for ----------

const hedged = /\b(fears?|could|may|might|would|if|whether|possible|posible|podr[ií]an?|temor\w*|rumou?rs?|rumores|plans?|planea\w*|weigh\w*|consider\w*|threat\w*|amenaza\w*|warns?|advierte\w*|ready|prepar\w*|simulacro|drill|exercise|ejercicio)\b/i;
const PAT = {
  underway: /\b(strikes? (hit|hits|begin|begins|began|under ?way)|launch(es|ed) (air ?)?strikes|begins? (bombing|the invasion|strikes|its attack)|began (bombing|the invasion|strikes|its attack)|has (struck|attacked|invaded|bombed)|(us|u\.s\.|american) (forces|troops|jets|warplanes|missiles) (strike|hit|bomb|attack|land)\w*|troops land(ed)?|explosions? (rock|hit|heard in)\w*|bombarde(a|an|aron|ó) |ataca(n|ron)? (a )?cuba|comenz[oó] (la invasi[oó]n|el ataque|el bombardeo)|inici[oó] (la invasi[oó]n|el ataque|el bombardeo)|desembarc(an|aron|ó))\b/i,
  ships: /\b(warships?|buques? de guerra|destroyers?|destructor(es)?|aircraft carrier|portaaviones|navy ship|strike group|grupo de ataque|amphibious|anfibio)\b/i,
  airClosed: /\b(airspace (is |was |has been )?(closed|shut)|clos(es|ed|ing) (its |the |cuban )?airspace|cierra (su |el )?espacio a[eé]reo|cierre del espacio a[eé]reo|no-fly zone|zona de exclusi[oó]n a[eé]rea|all flights (to cuba )?(cancel|suspend)\w*|suspend(s|ed) all flights)\b/i,
  leave: /\b(ordered departure|orders? (all )?(americans|citizens|staff|personnel|diplomats) to leave|leave (cuba )?immediately|do not travel|level 4|salgan (de cuba )?de inmediato|ultimatum|ultim[aá]tum|declar(es|ed|a|ó) (war|la guerra)|estado de guerra|state of war)\b/i,
  embassyShut: /\b(embassy (closes|closed|closing|evacuat\w*|suspends? operations)|cierra (su |la )?embajada|evac[uú]a\w* (su |la )?embajada|breaks? (off )?(diplomatic )?relations|severs? (diplomatic )?(ties|relations)|rompe (las )?relaciones)\b/i,
  diploMove: /\b(withdraw\w*|pulls?|pulled|retira\w*|downgrad\w*|expel\w*|expuls\w*|recall\w*|security council|consejo de seguridad|emergency (meeting|session)|sesi[oó]n de emergencia|sanctions?|sanciones)\b/i,
  mobilise: /\b(general mobili[sz]ation|movilizaci[oó]n general|martial law|ley marcial|estado de guerra|state of war)\b/i,
  blackout: /\b(nationwide blackout|total blackout|apag[oó]n (general|total|nacional|masivo)|colapso .{0,20}sistema el[eé]ctrico|desconexi[oó]n total)\b/i,
  alertInside: /\b(alerta m[aá]xima|maximum alert|combat readiness|disposici[oó]n combativa|air raid|sirens?|sirenas?|mobili[sz]\w+|moviliza\w+|curfew|toque de queda|evacuat\w*|evacuaci[oó]n|shelters?|refugios?)\b/i,
};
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

// A baseline needs a day of samples. Until then the rules that compare with "normal" stay silent.
function baseline(history, key, now) {
  const xs = (history || []).filter((h) => now - h.t < 7 * 24 * H && now - h.t > H && Number.isFinite(h[key]));
  if (xs.length < 8 || now - Math.min(...xs.map((h) => h.t)) < 24 * H) return null;
  return { value: median(xs.map((h) => h[key])), samples: xs.length, since: Math.min(...xs.map((h) => h.t)) };
}

// ---------- the six indicators ----------
// Each returns { id, name, state: 'normal' | 'changed' | 'alarm' | 'unknown', line, notes[], evidence[], asOf }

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

function posture({ aircraft, list, history, surge, fleet, now }) {
  const ev = pick2(list, (s) => PAT.ships.test(textOf(s)) && !PAT.underway.test(textOf(s)), now, 24);
  const out = { id: 'posture', name: tr('US military posture'), evidence: ev.slice(0, 4).map(evidence), notes: [] };
  if (!aircraft?.ok) {
    out.state = ev.length || tankerSurge(surge)?.high || fleetNear(fleet, now)?.big.length ? 'changed' : 'unknown';
    out.line = ev.length ? `${tr('No aircraft data right now.')} ${headline(ev[0].lead)}` : tr('No aircraft data right now.');
    return out;
  }
  const mil = aircraft.list.filter((a) => a.cls === 'mil');
  const kinds = {};
  for (const a of mil) kinds[roleKind(a.type)] = (kinds[roleKind(a.type)] || 0) + 1;
  // Aircraft flying into the US base at Guantánamo Bay are inside Cuban airspace by geography, not by intent.
  const inside = mil.filter((a) => a.over && nmBetween(a, GUANTANAMO) > 15);
  const combatNear = mil.filter((a) => roleKind(a.type) === 'combat' && a.coastNm != null && a.coastNm < 100);
  const eyesNear = mil.filter((a) => ['surveillance', 'tanker'].includes(roleKind(a.type)) && a.coastNm != null && a.coastNm < 150);
  const base = baseline(history, 'mil', now);
  const surge_ = base && base.value >= 2 && mil.length >= 8 && mil.length >= base.value * 1.5;

  const tank = tankerSurge(surge);
  const ships = fleetNear(fleet, now);
  out.state = inside.length || combatNear.length >= 4 ? 'alarm' : eyesNear.length || surge_ || ev.length || tank?.high || ships?.big.length ? 'changed' : 'normal';
  const byKind = Object.entries(kinds).sort((a, b) => b[1] - a[1]);
  const mix = byKind.map(([k, n]) => `${n} ${k}`).join(', ');
  out.line = mil.length
    ? trf('militaryBetween', `${plural(mil.length, 'military aircraft', 'military aircraft')} between Florida and Jamaica${mix ? ` (${mix})` : ''}.`, mil.length, byKind)
    : tr('No military aircraft visible between Florida and Jamaica.');
  if (inside.length) out.notes.push(trf('militaryInside', `${plural(inside.length, 'military aircraft', 'military aircraft')} inside Cuban airspace away from Guantánamo Bay: ${inside.map((a) => a.call).join(', ')}.`, inside.length, inside.map((a) => a.call).join(', ')));
  if (combatNear.length) out.notes.push(trf('combatNear', `${plural(combatNear.length, 'combat aircraft', 'combat aircraft')} within 100 nautical miles of the coast.`, combatNear.length));
  if (eyesNear.length) out.notes.push(trf('eyesNear', `Surveillance or tanker aircraft within 150 nautical miles of the coast: ${eyesNear.map((a) => `${a.call} (${a.type})`).join(', ')}.`, eyesNear.map((a) => `${a.call} (${a.type})`).join(', ')));
  out.notes.push(base ? trf('usualCount', `Usual count over the past ${Math.round((now - base.since) / (24 * H))} days: ${base.value}.`, Math.round((now - base.since) / (24 * H)), base.value) : tr('No comparison with a normal day yet: the page needs a full day of readings first.'));
  if (ev.length) out.notes.push(trf('shipMovement', `Ship movement reported ${ago(ev[0].first, now)} by ${ev[0].outlets.length} outlets.`, ago(ev[0].first, now), ev[0].outlets.length));
  if (tank) out.notes.push(trf('tankersToday', `${plural(tank.today, 'tanker')} and ${plural(tank.airlift, 'transport')} seen between Florida and the southern Caribbean today${tank.usual != null ? `, against a usual ${tank.usual} tankers` : ''}.${tank.high ? ' That is a surge.' : ''}`, tank));
  if (ships?.big.length) out.notes.push(trf('trackerNames', `The weekly Navy tracker of ${new Date(ships.post.date).toISOString().slice(0, 10)} names ${ships.big.map((x) => `${x.name} (${x.hull})`).join(', ')} in the ${ships.big[0].region}.`, new Date(ships.post.date).toISOString().slice(0, 10), ships.big.map((x) => `${x.name} (${x.hull})`).join(', '), ships.big[0].region));
  out.notes.push(tr('Aircraft with transponders off do not appear, and ships are known only from press reports.'));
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

// What the FAA (Federal Aviation Administration) has in force. Returns evidence rows in the same shape
// as news stories, marked official, so they show under the indicator and at the top of the page.
export function faaReading(faa, now) {
  if (!faa) return { special: [], cuba: [], prohibition: false };
  // The FAA's own words stay in English. In Spanish the row says so, to get the mark.
  const row = (title, url, ts, theirs) => ({ lead: theirs && ES ? { title, url, lang: 'en' } : { title, url }, first: ts ? Date.parse(ts) : now, ts: ts ? Date.parse(ts) : now, outlets: ['FAA'], official: true });
  const live = (faa.advisories || []).filter((a) => a.cause === 'special' && (!a.ends || Date.parse(a.ends) > now));
  // One line for all of them: the count is the news, not each route.
  const special = live.length
    ? [row(trf('faaReroutes', `FAA has ${live.length === 1 ? 'a flight reroute' : `${live.length} flight reroutes`} in force around Florida, giving "special operations" as the reason`, live.length), 'https://www.fly.faa.gov/adv/advADB', live.map((a) => a.sent).sort().pop())]
    : [];
  special.count = live.length;
  const named = faa.kicz?.cuba || [];
  const cuba = named.map((k) => row(k.title, k.url, k.firstSeen, true));
  return { special, cuba, prohibition: named.some((k) => /prohibit/i.test(k.title)) };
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
  out.line = `${civil == null ? tr('No aircraft data right now.') : trf('civilOver', `${plural(civil, 'civil aircraft', 'civil aircraft')} over Cuba now.`, civil)}${moves.length ? ` ${headline(moves[0].lead)}` : ''}`;
  if (ratio != null) out.notes.push(trf('shareOfUsual', `That is ${Math.round(ratio * 100)}% of the usual ${base.value}. Traffic thinning out is an early sign that airlines are avoiding the area.`, Math.round(ratio * 100), base.value));
  else out.notes.push(tr('No comparison with a normal day yet: the page needs a full day of readings first.'));
  if (closed.length) out.notes.push(tr('Outlets report a closure of airspace or a halt to flights.'));
  if (f.special.length) out.notes.push(trf('faaAdvisories', `${plural(f.special.count, 'FAA traffic advisory', 'FAA traffic advisories')} in force with "special operations" given as the reason. The FAA does not say what the operations are.`, f.special.count));
  if (us?.missing.length) out.notes.push(trf('flightsMissing', `${plural(us.missing.length, 'regular flight')} to Havana ${us.missing.length === 1 ? 'has' : 'have'} not appeared today: ${us.missing.map((x) => x.call).join(', ')}.`, us.missing.length, us.missing.map((x) => x.call).join(', ')));
  if (us?.stopped) out.notes.push(trf('flightsStopped', `No US airline flight has been seen heading into Cuba for 24 hours. The usual number is ${us.usual} a day.`, us.usual));
  else if (us?.last) out.notes.push(trf('lastFlightIn', `Last US airline flight seen heading into Cuba: ${us.last.call} to ${us.last.airport}, ${ago(Date.parse(us.last.at), now)}.`, us.last.call, us.last.airport, ago(Date.parse(us.last.at), now)));
  if (f.cuba.length) out.notes.push(trf('noticesNameCuba', `${plural(f.cuba.length, 'US security notice')} for airlines names Cuba.`, f.cuba.length));
  else if (faa?.parts?.kicz === true) out.notes.push(tr('No US security notice for airlines names Cuba.'));
  return out;
}

function official({ list, items, travel, now }) {
  const direct = items.filter((i) => (i.lane === 'official' || i.lane === 'accounts') && now - Date.parse(i.ts) < 48 * H);
  const hard = [...direct.filter((i) => PAT.leave.test(i.title)).map((i) => ({ lead: i, first: Date.parse(i.ts), outlets: [i.sourceName], official: true })), ...pick(list, (s) => PAT.leave.test(textOf(s)) && !hedged.test(s.lead.title), now, 48)];
  const said = pick2(list, (s) => s.topics.includes('official'), now, 24);
  const out = { id: 'official', name: tr('Official words'), evidence: [...hard, ...said].slice(0, 4).map(evidence), notes: [] };
  const level = travel?.level || null;
  out.state = hard.length || level === 4 || travel?.departure === 'ordered' ? 'alarm' : said.length || level === 3 || travel?.departure || direct.some((i) => now - Date.parse(i.ts) < 24 * H) ? 'changed' : 'normal';
  const latest = direct.find((i) => now - Date.parse(i.ts) < 24 * H);
  out.line = `${level ? trf('advisoryLevel', `US travel advisory for Cuba: level ${level} of 4.`, level) : tr('US travel advisory level not read.')}${hard.length ? ` ${headline(hard[0].lead)}` : said.length ? ` ${headline(said[0].lead)}` : latest ? ` ${latest.sourceName}: ${headline(latest)}` : ` ${tr('No new official statement in the past day.')}`}`;
  if (level) out.notes.push(trf('advisoryChanged', `Level 4 means "do not travel". The advisory was last changed ${travel.changed ? new Date(travel.changed).toISOString().slice(0, 10) : 'on an unknown date'}.`, travel.changed ? new Date(travel.changed).toISOString().slice(0, 10) : null));
  if (travel?.departure) out.notes.push(trf('advisoryDeparture', `The advisory says the State Department has ${travel.departure} the departure of embassy staff or their families.`, travel.departure));
  // Statements straight from officials and their accounts, shown in full under the indicator.
  out.posts = direct.slice(0, 8).map((i) => ({ who: i.sourceName, text: asWritten(i), url: i.url, ts: i.ts, x: i.lane === 'accounts', ...(inEnglish(i) ? { en: true } : null) }));
  return out;
}

function diplomacy({ list, advisories, now }) {
  const shut = pick(list, (s) => PAT.embassyShut.test(textOf(s)) && !hedged.test(s.lead.title), now, 48);
  const moves = pick2(list, (s) => s.topics.includes('diplomacy') && PAT.diploMove.test(textOf(s)), now, 48);
  const out = { id: 'diplomacy', name: tr('Diplomacy'), evidence: [...new Set([...shut, ...moves])].slice(0, 4).map(evidence), notes: [] };
  const top = (advisories?.items || []).filter((a) => a.rank === 3);
  const fresh = top.filter((a) => a.changed && now - Date.parse(a.changed) < 72 * H);
  out.state = shut.length || fresh.length ? 'alarm' : moves.length || top.length ? 'changed' : 'normal';
  if (top.length) out.notes.push(trf('adviseAgainst', `${top.map((a) => a.country).join(' and ')} ${top.length === 1 ? 'advises' : 'advise'} against all travel to Cuba${fresh.length ? ', changed in the past three days' : ''}.`, top.map((a) => a.country), fresh.length > 0));
  out.line = shut.length ? headline(shut[0].lead) : moves.length ? headline(moves[0].lead) : tr('No confirmed diplomatic move in the past two days.');
  out.notes.push(tr('Countries pulling staff or closing embassies tend to act on warnings the public has not seen.'));
  return out;
}

function inside({ list, internet, now }) {
  const mob = pick(list, (s) => PAT.mobilise.test(textOf(s)) && !hedged.test(s.lead.title), now, 48);
  const dark = pick2(list, (s) => PAT.blackout.test(textOf(s)), now, 24);
  const alert = pick2(list, (s) => s.topics.includes('inside') && PAT.alertInside.test(textOf(s)), now, 24);
  const out = { id: 'inside', name: tr('Inside Cuba'), evidence: [...new Set([...mob, ...dark, ...alert])].slice(0, 4).map(evidence), notes: [], chart: internet?.points || null };
  const pct = internet?.latestPct ?? null;
  out.state = (pct != null && pct < 60) || mob.length ? 'alarm' : (pct != null && pct < 90) || dark.length || alert.length ? 'changed' : pct == null ? 'unknown' : 'normal';
  out.line = `${pct == null ? tr('Internet connectivity not read.') : trf('connectivityAt', `Internet connectivity at ${pct}% of normal.`, pct)}${mob.length ? ` ${headline(mob[0].lead)}` : dark.length ? ` ${headline(dark[0].lead)}` : alert.length ? ` ${headline(alert[0].lead)}` : ''}`;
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

function market({ markets, moves, now }) {
  const m = attackMarket(markets?.items || []);
  const out = { id: 'market', name: tr('Market odds'), evidence: [], notes: [], market: m };
  if (!m) {
    out.state = 'unknown';
    out.line = tr('No open market on a strike found.');
    return out;
  }
  const c = m.change24;
  const recent = moves.filter((x) => now - x.ts < 6 * H);
  const jump = recent.reduce((best, x) => (!best || x.delta > best.delta ? x : best), null);
  out.state = m.prob >= 50 || (c != null && c >= 20) || (jump && jump.delta >= 15) ? 'alarm' : m.prob >= 15 || (c != null && Math.abs(c) >= 5) || recent.some((x) => Math.abs(x.delta) >= 5) ? 'changed' : 'normal';
  out.line = trf('marketLine', `${m.question} ${m.prob}%${c ? `, ${c > 0 ? 'up' : 'down'} ${Math.abs(c)} points in 24 hours` : ''}.`, m.question, m.prob, c);
  out.notes.push(trf('marketVolume', `People betting real money on Polymarket, $${Math.round(m.volume).toLocaleString('en-US')} traded. Thin markets swing on rumor, and a bet is not knowledge.`, Math.round(m.volume).toLocaleString('en-US')));
  for (const x of recent.slice(0, 2)) out.notes.push(trf('oddsWent', `Within an hour, odds on "${x.question}" went from ${x.from}% to ${x.to}%.`, x.question, x.from, x.to));
  return out;
}

// ---------- overall ----------

// inputs: { items, signals, travel, aircraft: { ok, list:[{cls,type,call,over,coastNm,lat,lon}] }, history, surge, now }
export function assess(inputs) {
  const now = inputs.now;
  const list = relevantStories(inputs.items || [], now);
  const net = inputs.signals?.internet?.series?.find((s) => s.source === 'bgp') || inputs.signals?.internet?.series?.[0] || null;
  const markets = inputs.signals?.markets;
  const moves = marketMoves(markets, now);
  const ctx = { ...inputs, list, internet: net, markets, moves, faa: inputs.signals?.faa, advisories: inputs.signals?.advisories, fleet: inputs.signals?.fleet };
  const indicators = [posture(ctx), airspace(ctx), official(ctx), diplomacy(ctx), inside(ctx), market(ctx)];

  const under = pick(list, (s) => PAT.underway.test(s.lead.title) && !hedged.test(s.lead.title), now, 12);
  const alarms = indicators.filter((i) => i.state === 'alarm');
  const changed = indicators.filter((i) => i.state === 'changed');
  const level = under.length ? 'underway' : alarms.length >= 2 ? 'imminent' : alarms.length >= 1 || changed.length >= 3 ? 'elevated' : 'quiet';
  const why = under.length
    ? trf('attackInProgress', `${under[0].outlets.length} outlets report an attack in progress.`, under[0].outlets.length)
    : alarms.length
      ? trf('atAlarm', `${plural(alarms.length, 'indicator')} at alarm level: ${alarms.map((i) => i.name).join(', ')}.`, alarms.length, alarms.map((i) => i.name).join(', '))
      : changed.length
        ? trf('changedFromNormal', `${plural(changed.length, 'indicator')} changed from normal: ${changed.map((i) => i.name).join(', ')}. None at alarm level.`, changed.length, changed.map((i) => i.name).join(', '))
        : tr('All six indicators read normal.');
  return { level, why, indicators, underway: under.slice(0, 3).map(evidence), stories: list, moves };
}
