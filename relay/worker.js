// Relay for Cloudflare Workers (the free plan is enough). It holds two things the page cannot get
// by itself, inside one small Durable Object (a single always-consistent instance):
//
//   GET  /cuba    Latest aircraft positions, and a note that someone is watching.
//   GET  /wanted  Whether a page asked for aircraft in the last 10 minutes.
//   POST /ingest  New aircraft positions, from the GitHub workflow (needs the INGEST_TOKEN secret).
//                 Aircraft networks refuse requests from Cloudflare, so GitHub fetches and pushes them,
//                 and only while /wanted says someone is watching.
//   GET  /x       Posts from X, found by Grok (xAI API). Runs only when a page asks, so no credits are
//                 spent while nobody is looking: news outlets, officials, what is going viral, and
//                 reported ship positions. Each answer is kept for X_TTL_MIN minutes (default 60),
//                 with at most X_DAILY_MAX refreshes a day (default 10) and X_TOTAL_MAX ever (default 45).
//                 Needs XAI_API_KEY.
//
//   GET  /brief   A short situation summary and up to three recent events that three or more separate outlets
//                 (or an official source) reported, written by
//                 Grok from the headlines the collector already gathered (NEWS_URL). No web or X search,
//                 so a refresh costs a little under one US cent. Kept for BRIEF_TTL_MIN minutes (default 30),
//                 with at most BRIEF_DAILY_MAX a day (default 36) and BRIEF_TOTAL_MAX ever (default 450).
//
//   (timer)       Every minute Cloudflare wakes the relay. Every 5 minutes it starts the collector workflow
//                 on GitHub, whose own scheduler runs hours late. When someone is watching and no aircraft
//                 have arrived for 90 seconds, it starts the live feed workflow too. Needs the GH_TOKEN
//                 secret (a fine-grained token with Actions read and write on this one repository) and
//                 GH_REPO. GET /health shows when it last ran and what GitHub answered.
//
// If ALLOWED_ORIGIN is set, only requests from the sites it lists count as someone watching or may start a
// paid refresh. A determined outsider can fake that, which is why the total cap exists.

const X_HANDLES = ['DiazCanelB', 'BrunoRguezP', 'CubaMINREX', 'CarlosFdeCossio', 'SecRubio', 'WHAAsstSecty', 'USEmbCuba', 'Southcom', '14ymedio', 'MarioJPenton'];
const X_MODELS = ['grok-4-1-fast', 'grok-4-fast']; // the cheap search models only: never fall through to a dearer one
const WANTED_MS = 10 * 60000;
const BRIEF_VERSION = 2;

// A setting counts when it is a number, including 0. Anything else falls back to the default.
const setting = (v, fallback) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? fallback : Number(v));
// ALLOWED_ORIGIN may list several addresses separated by commas, for a site reachable under more than one.
const fromSite = (request, env) => !env.ALLOWED_ORIGIN || env.ALLOWED_ORIGIN.split(',').map((o) => o.trim()).includes(request.headers.get('Origin'));

const json = (body, maxAge = 0, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': maxAge ? `public, max-age=${maxAge}` : 'no-store' } });

// The analysts get a search of their own, limited to their accounts. Asked for as one list among five,
// their posts were often missed.
async function askAnalysts(env, lastModel) {
  const base = env.XAI_BASE_URL || 'https://api.x.ai/v1';
  const from_date = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
  const prompt =
    `Search the timelines of these X accounts: ${X_ANALYSTS.map((x) => '@' + x).join(', ')}. ` +
    'For each account, give its 3 most recent posts from the last 72 hours that it wrote itself: original posts, threads and quote posts with its own comment. ' +
    'Prefer posts about Cuba (the United States and Cuba, military activity around Cuba, events inside Cuba), and fill up with its other recent posts only if it has fewer than 3 about Cuba. ' +
    `Leave out plain reposts of other accounts. Newest first. Each post has this shape: ${post}\n` +
    'For every post that is not in English, text_en is required: a faithful English translation of the whole post. ' +
    'Return ONLY a JSON object {"analysts": [...]}, with no prose and no code fence. Never invent or paraphrase a post. An empty list is fine.';
  const models = env.XAI_MODEL ? [env.XAI_MODEL] : [...new Set([lastModel, ...X_MODELS].filter(Boolean))];
  let err = 'no model tried';
  // First with the search limited to these accounts. If that setting is refused, without it.
  for (const tool of [{ type: 'x_search', from_date, allowed_x_handles: X_ANALYSTS }, { type: 'x_search', from_date }]) {
    for (const model of models) {
      const res = await fetch(`${base}/responses`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.XAI_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, input: [{ role: 'user', content: prompt }], tools: [tool] }),
      });
      if (!res.ok) {
        err = `xAI answered ${res.status} for the analysts${await reason(res)}`;
        if ([400, 404, 422].includes(res.status)) continue;
        throw new Error(err);
      }
      const j = await res.json();
      const text = j.output_text || (j.output || []).flatMap((o) => o.content || []).map((c) => c.text || '').join('');
      const m = text.match(/\{[\s\S]*\}/);
      if (!m) throw new Error('Grok did not return the analysts');
      const mine = (p) => X_ANALYSTS.some((a) => a.toLowerCase() === p.handle.toLowerCase()) && !/^RT @/i.test(p.text);
      const all = posts(JSON.parse(m[0]).analysts, 12);
      return { analysts: all.filter(mine).sort((x, y) => Date.parse(y.ts) - Date.parse(x.ts)).slice(0, 9), seen: all.length, usage: j.usage || null };
    }
  }
  throw new Error(err);
}

// Government accounts on both sides get a search of their own too, for what they say about Cuba.
async function askGov(env) {
  const base = env.XAI_BASE_URL || 'https://api.x.ai/v1';
  const from_date = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  const prompt =
    `Search the timelines of these government X accounts: ${X_GOV.map((x) => '@' + x).join(', ')}. ` +
    'For each account, give its most recent posts from the last 24 hours about Cuba: the United States and Cuba, military action against Cuba, statements, warnings and orders about it. ' +
    'At most 3 posts per account, only posts the account wrote itself (original posts, threads, quote posts with its own comment, and video or image posts with its own caption), newest first. ' +
    `Leave out an account that has not posted about Cuba, and leave out plain reposts. Each post has this shape: ${post}\n` +
    'For every post that is not in English, text_en is required: a faithful English translation of the whole post. ' +
    'Second list, "strikes": every place in Cuba that these accounts say was struck by United States forces in the last 72 hours, one entry per place and target. Each: ' +
    '{"target": "what was hit, in a few of the post\'s own words, such as naval shipyard", ' +
    `"place": "the town or city in Cuba the post names, exactly one of: ${STRIKE_PLACES.join(', ')}; or null if it names none of them", ` +
    '"quote": "the exact words from the post that say it was struck", "url": "link to the post", "posted_at": "ISO 8601 UTC time", "handle": "account that posted it"}. ' +
    'Only strikes that a post states as having happened. Never guess a place.\n' +
    'Return ONLY a JSON object {"gov": [...], "strikes": [...]}, with no prose and no code fence. Never invent or paraphrase a post. An empty list is fine.';
  const models = env.XAI_MODEL ? [env.XAI_MODEL] : X_MODELS;
  let err = 'no model tried';
  for (const tool of [{ type: 'x_search', from_date, allowed_x_handles: X_GOV }, { type: 'x_search', from_date }]) {
    for (const model of models) {
      const res = await fetch(`${base}/responses`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.XAI_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, input: [{ role: 'user', content: prompt }], tools: [tool] }),
      });
      if (!res.ok) {
        err = `xAI answered ${res.status} for the government accounts${await reason(res)}`;
        if ([400, 404, 422].includes(res.status)) continue;
        throw new Error(err);
      }
      const j = await res.json();
      const text = j.output_text || (j.output || []).flatMap((o) => o.content || []).map((c) => c.text || '').join('');
      const m = text.match(/\{[\s\S]*\}/);
      if (!m) throw new Error('Grok did not return the government posts');
      const mine = (p) => X_GOV.some((a) => a.toLowerCase() === p.handle.toLowerCase()) && !/^RT @/i.test(p.text);
      const parsed = JSON.parse(m[0]);
      const all = posts(parsed.gov, 24);
      const strikes = (Array.isArray(parsed.strikes) ? parsed.strikes : [])
        .filter((x) => x && x.quote && x.target)
        .slice(0, 20)
        .map((x) => {
          const handle = str(x.handle, 30).replace(/^@/, '');
          return { target: str(x.target, 80), place: STRIKE_PLACES.includes(x.place) ? x.place : null, quote: str(x.quote, 260), url: /^https:\/\//.test(x.url || '') ? x.url : handle ? `https://x.com/${handle}` : null, ts: when(x.posted_at), handle };
        })
        .filter((x) => X_GOV.some((a) => a.toLowerCase() === x.handle.toLowerCase()));
      return { gov: all.filter(mine).sort((x, y) => Date.parse(y.ts) - Date.parse(x.ts)), strikes, seen: all.length, usage: j.usage || null };
    }
  }
  throw new Error(err);
}

// What Grok is asked for, in one request, so the page can show posts as headlines:
//   outlets    the latest post on the situation from each of a list of large news accounts
//   officials  posts from government and reporter accounts
//   viral      what is spreading on X in the past 10 hours
//   analysts   the latest posts from the analysts named in X_ANALYSTS
//   gov        what the government accounts named in X_GOV say about Cuba
//   ships      US Navy and Coast Guard ships reported near Cuba, with the words that give the position
// The first three are shown when they have posted. The rest fill in for any of them that has not.
const X_OUTLETS = ['FoxNews', 'nytimes', 'CNN', 'Reuters', 'AP', 'BBCWorld', 'WSJ', 'business', 'NBCNews', 'CBSNews', 'ABC', 'washingtonpost', 'MiamiHerald', 'axios', 'politico'];
// Raised when the question put to Grok changes, so the stored answer is replaced at the next visit.
const X_VERSION = 6;
// The analysts' store has its own number, so changing their search does not force a main refresh.
const A_VERSION = 2;
// Government accounts: the White House, the President, the press secretary, the Secretary and Department
// of War, the State Department and its Secretary, Southern Command, and Cuba's president and foreign ministry.
// The search takes ten accounts at most.
const X_GOV = ['WhiteHouse', 'POTUS', 'PressSec', 'SecWar', 'DeptofWar', 'StateDept', 'SecRubio', 'Southcom', 'DiazCanelB', 'CubaMINREX'];
const G_VERSION = 3;
// Places a strike report can be pinned to. The page holds the position of each.
const STRIKE_PLACES = ['Havana', 'Mariel', 'Matanzas', 'Varadero', 'Cienfuegos', 'Santa Clara', 'Camagüey', 'Holguín', 'Santiago de Cuba', 'Guantánamo', 'Pinar del Río', 'San Antonio de los Baños', 'Bejucal', 'Cabañas', 'Nuevitas', 'Moa', 'Isla de la Juventud', 'Sancti Spíritus', 'Ciego de Ávila', 'Las Tunas', 'Bayamo', 'Manzanillo', 'San Julián', 'Artemisa', 'Güines', 'Baracoa'];
// Analysts the owner follows closely. Their own posts get a section of the page to themselves.
const X_ANALYSTS = ['agusantonetti', 'BrianPFonseca', 'Darkfibr3'];
const PLACES_FOR_SHIPS = ['north coast of Cuba', 'south coast of Cuba', 'Havana', 'Mariel', 'Matanzas', 'Varadero', 'Cienfuegos', 'Santiago de Cuba', 'Guantánamo Bay', 'Holguín', 'Isla de la Juventud', 'Pinar del Río', 'Key West', 'Miami', 'Florida Straits', 'Windward Passage', 'Yucatán Channel', 'Cayman Islands', 'Jamaica', 'Bahamas'];

// Each refresh finds a different handful of posts, so a ship reported an hour ago can be missing from
// the next answer. Ship reports are therefore kept for 48 hours and new ones are added to them. The
// same post about the same ship counts once, and the copy that says more about the position is kept.
function mergeShipReports(old, fresh, now) {
  const key = (x) => `${x.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}|${/\/status\/\d+/.test(x.url || '') ? x.url : x.quote.toLowerCase().slice(0, 80)}`;
  const detail = (x) => (x.near ? 2 : 0) + (x.distance_nm != null ? 1 : 0) + (x.bearing ? 1 : 0);
  const byKey = new Map();
  for (const x of [...(old || []), ...(fresh || [])]) {
    if (!x || !x.name || !x.quote || !(now - Date.parse(x.ts) < 48 * 3600e3)) continue;
    const had = byKey.get(key(x));
    if (!had || detail(x) >= detail(had)) byKey.set(key(x), x);
  }
  return [...byKey.values()].sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts)).slice(0, 30);
}

// The shape every post is asked for in, and the cleaning of what comes back.
const post =
  '{"handle": "account handle without @", "name": "display name", "text": "the post text, verbatim, in its original language, at most 280 characters", ' +
  '"lang": "two-letter language code of the post", "text_en": "a faithful English translation if the post is not in English, otherwise null", ' +
  '"url": "https://x.com/<handle>/status/<id>", "posted_at": "ISO 8601 UTC time", "likes": number or null, "reposts": number or null, "views": number or null}';

// The service's own short explanation of a refusal, such as credits having run out.
const reason = async (res) => { try { const t = (await res.text()).replace(/\s+/g, ' '); const m = t.match(/"(?:error|message)"\s*:\s*"([^"]{4,90})/); return m ? `: ${m[1]}` : ''; } catch { return ''; } };
// What the last search of a kind cost, in US dollars.
const usd = (u) => (u?.cost_in_usd_ticks ? Math.round(u.cost_in_usd_ticks / 1e8) / 100 : null);
const str = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const count = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.max(0, Math.round(Number(v))) : null);
const when = (v) => new Date(Date.parse(v) || Date.now()).toISOString();
const xUrl = (u, handle) => (/^https:\/\/(x|twitter)\.com\/[^/]+\/status\/\d+/.test(u || '') ? u : `https://x.com/${handle}`);
const posts = (list, max) =>
  (Array.isArray(list) ? list : [])
    .filter((p) => p && p.text && p.handle)
    .slice(0, max)
    .map((p) => {
      const handle = str(p.handle, 30).replace(/^@/, '');
      const lang = str(p.lang, 5).toLowerCase() || 'en';
      return {
        handle, name: str(p.name, 60) || handle, text: str(p.text, 320), lang,
        text_en: lang !== 'en' && p.text_en ? str(p.text_en, 400) : null,
        url: xUrl(p.url, handle), ts: when(p.posted_at), likes: count(p.likes), reposts: count(p.reposts), views: count(p.views),
      };
    });

async function askGrok(env, lastModel) {
  const base = env.XAI_BASE_URL || 'https://api.x.ai/v1';
  const from_date = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  const prompt =
    'Use X search. The subject is the standoff between the United States and Cuba and the possibility of a US military attack on Cuba. Return four lists.\n' +
    `1. "outlets": the most recent post about this subject from the last 24 hours by each of these news accounts, one post per account at most, and 9 posts at most: @${X_OUTLETS.join(', @')}. Check @${X_OUTLETS.slice(0, 3).join(', @')} first. Leave out an account that has not posted on it.\n` +
    `2. "officials": posts about this subject from the last 24 hours by these accounts: ${X_HANDLES.map((x) => '@' + x).join(', ')}. At most 10, newest first.\n` +
    '3. "viral": the posts about this subject that spread most widely on X in the last 10 hours, judged by reposts, likes and views, from any account. At most 6, most widely spread first. ' +
    'Skip jokes and pure opinion with no claim of fact.\n' +
    '4. "ships": US Navy or US Coast Guard ships reported near Cuba in the last 48 hours. One entry per ship per report, at most 8. Each: ' +
    '{"name": "ship name, or a description such as unnamed destroyer", "type": "kind of ship", ' +
    `"near": "the place the report names, exactly one of: ${PLACES_FOR_SHIPS.join(', ')}; or null if the report names none of them", ` +
    '"distance_nm": distance from that place in nautical miles if the report states one (convert kilometres or miles), otherwise null, ' +
    '"bearing": "N, NE, E, SE, S, SW, W or NW of that place if the report says, otherwise null", ' +
    '"quote": "the exact words from the post that give the position", "url": "link to the post", "posted_at": "ISO 8601 UTC time", "handle": "account that posted it"}. ' +
    'Use "north coast of Cuba" or "south coast of Cuba" when a report names only that side. Never guess a position: if a report only says "off Cuba", set near to null.\n' +
    `Every post in lists 1 to 3 has this shape: ${post}\n` +
    'Return ONLY a JSON object {"outlets": [...], "officials": [...], "viral": [...], "ships": [...]}, with no prose and no code fence. ' +
    'Never invent, merge or paraphrase a post, and never invent a number. An empty list is fine.';
  let err = 'no model tried';
  for (const model of env.XAI_MODEL ? [env.XAI_MODEL] : [...new Set([lastModel, ...X_MODELS].filter(Boolean))]) {
    const res = await fetch(`${base}/responses`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.XAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: [{ role: 'user', content: prompt }], tools: [{ type: 'x_search', from_date }] }),
    });
    if (!res.ok) {
      err = `xAI answered ${res.status} for model ${model}${await reason(res)}`;
      if ([400, 404, 422].includes(res.status)) continue; // likely an unknown model name: try the next
      throw new Error(err);
    }
    const j = await res.json();
    const text = j.output_text || (j.output || []).flatMap((o) => o.content || []).map((c) => c.text || '').join('');
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('Grok did not return a list');
    const parsed = JSON.parse(m[0]);
    const ships = (Array.isArray(parsed.ships) ? parsed.ships : [])
      .filter((x) => x && x.name && x.quote)
      .slice(0, 8)
      .map((x) => {
        const handle = str(x.handle, 30).replace(/^@/, '');
        const d = Number(x.distance_nm);
        return {
          name: str(x.name, 60), type: str(x.type, 60),
          near: PLACES_FOR_SHIPS.includes(x.near) ? x.near : null,
          distance_nm: Number.isFinite(d) && x.distance_nm !== null && d >= 0 && d <= 600 ? Math.round(d) : null,
          bearing: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].includes(x.bearing) ? x.bearing : null,
          quote: str(x.quote, 260), url: /^https:\/\//.test(x.url || '') ? x.url : handle ? `https://x.com/${handle}` : null, ts: when(x.posted_at), handle,
        };
      });
    return { outlets: posts(parsed.outlets, 9), officials: posts(parsed.officials, 10), viral: posts(parsed.viral, 6), ships, model, usage: j.usage || null };
  }
  throw new Error(err);
}

// ---------- situation brief ----------

// Headlines that tell the same story are grouped, so an event counts once however many outlets carry it.
const STOP = new Set('the a an of to in on for and as at by with from is are its his her after over amid says say new de la el en los las del que y un una por con se su al es tras ante sobre para cuba cuban cubans cubano cubana eeuu ee uu us usa united states estados unidos'.split(' '));
const keyWords = (t) => new Set(String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((w) => w.length > 2 && !STOP.has(w)));
function stories(items) {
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
  return out;
}

// What Grok may use: recent headlines for the summary, and the events that count as corroborated.
// Corroborated means three or more separate outlets outside Cuban state media carried the story
// within two days, or it comes from an official source. Rumors and social posts never count.
export function briefPack(items, now, minOutlets = 3, known = new Set()) {
  const press = items
    .filter((i) => i.lane !== 'rumor' && i.lane !== 'accounts' && i.major !== false && now - Date.parse(i.ts) < 48 * 3600e3)
    .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
  const events = [];
  for (const c of stories(press)) {
    const outlets = [...new Set(c.items.filter((i) => i.lane !== 'state').map((i) => i.sourceName))];
    const official = c.items.find((i) => i.lane === 'official');
    if (outlets.length < minOutlets && !official) continue;
    // Lead with an English headline when there is one, and with the earliest report's time.
    const lead = c.items.find((i) => i.lang === 'en') || c.items[0];
    const first = c.items.reduce((a, b) => (Date.parse(a.ts) < Date.parse(b.ts) ? a : b));
    events.push({ title: lead.title, url: lead.url, ts: first.ts, outlets: outlets.slice(0, 6), official: !!official });
    if (events.length >= 30) break;
  }
  const headlines = press.filter((i) => now - Date.parse(i.ts) < 24 * 3600e3).slice(0, 70).map((i) => ({ title: i.title, source: i.sourceName, lane: i.lane, ts: i.ts }));
  // Headlines not in English, for translation: first those that lead a story carried by two or more
  // outlets, then the newest others. `known` holds what earlier runs already translated.
  const leads = stories(press).filter((c) => !c.items.some((i) => i.lang === 'en') && new Set(c.items.map((i) => i.sourceName)).size >= 2).map((c) => c.items[0].title);
  // Then headlines on the subject, then everything else not in English.
  const onTopic = /buque|guerra|militar|ataque|invasi|bombarde|tropas|misil|dron|vuelos|espacio a[eé]reo|\bfaa\b|diplom|embajada|sancion|trump|rubio|pent[aá]gono|ee\.? ?uu|estados unidos|washington|apag[oó]n|moviliza|sirenas|evacua/i;
  const rest = press.filter((i) => i.lang && i.lang !== 'en').map((i) => i.title);
  const foreign = [...new Set([...leads, ...rest.filter((t) => onTopic.test(t)), ...rest])].filter((t) => !known.has(t)).slice(0, 120);
  return { events, headlines, foreign };
}

async function askBrief(env, pack, lastModel) {
  const base = env.XAI_BASE_URL || 'https://api.x.ai/v1';
  const hhmm = (ts) => new Date(ts).toISOString().slice(5, 16).replace('T', ' ');
  const prompt =
    'You write the top box of a public monitoring page about Cuba. Use ONLY the material below. Add no fact from memory, no forecast and no advice. ' +
    'Plain English, past or present tense, no adjectives of alarm. Spell out every acronym the first time it appears, for example "Federal Aviation Administration (FAA)".\n\n' +
    '1. "summary": exactly 2 sentences for a reader asking whether a United States attack on Cuba is coming. First sentence: the most important confirmed development of the past day. ' +
    'Second sentence: what remains unclear or disputed. No list of headlines, no background, nothing unrelated to that question. ' +
    'Attribute contested claims to who makes them (for example "Cuban state media say").\n' +
    '2. "events": up to 3 of the most recent distinct events from the CORROBORATED list. Each was carried by three or more separate outlets or comes from an official source. ' +
    'An event is something a government, military, company or official did or announced, or something that physically happened (a movement, an order, an outage, an arrest). ' +
    'Skip analysis, explainers, opinion, statistics and background pieces, even if they are newer. Never pick two entries about the same event: give fewer than 3 instead. ' +
    'State only what the headline itself says, and copy names of countries and organisations exactly as they appear there. ' +
    'For each give its id and one sentence saying what happened. Newest first.\n\n' +
    '3. "titles": a faithful English translation of every headline in the TO TRANSLATE list, each as {"id": n, "en": "..."}. Translate, do not summarise or add.\n\n' +
    'Return ONLY a JSON object {"summary": "...", "events": [{"id": 0, "text": "..."}], "titles": [{"id": 0, "en": "..."}]}, with no prose and no code fence.\n\n' +
    `Time now (UTC): ${hhmm(Date.now())}\n\nCORROBORATED (id | first reported, UTC | headline | carried by):\n` +
    pack.events.map((e, i) => `${i} | ${hhmm(e.ts)} | ${e.title} | ${e.official ? 'official source; ' : ''}${e.outlets.join(', ')}`).join('\n') +
    '\n\nRECENT HEADLINES (time UTC | source | kind | headline):\n' +
    pack.headlines.map((h) => `${hhmm(h.ts)} | ${h.source} | ${h.lane} | ${h.title}`).join('\n') +
    '\n\nTO TRANSLATE (id | headline):\n' +
    (pack.foreign.length ? pack.foreign.map((t, i) => `${i} | ${t}`).join('\n') : '(none)');
  let err = 'no model tried';
  for (const model of env.XAI_MODEL ? [env.XAI_MODEL] : [...new Set([lastModel, ...X_MODELS].filter(Boolean))]) {
    const res = await fetch(`${base}/responses`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.XAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: [{ role: 'user', content: prompt }] }),
    });
    if (!res.ok) {
      err = `xAI answered ${res.status} for model ${model}${await reason(res)}`;
      if ([400, 404, 422].includes(res.status)) continue;
      throw new Error(err);
    }
    const j = await res.json();
    const text = j.output_text || (j.output || []).flatMap((o) => o.content || []).map((c) => c.text || '').join('');
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('Grok did not return the brief');
    const parsed = JSON.parse(m[0]);
    const seen = new Set();
    const events = (Array.isArray(parsed.events) ? parsed.events : [])
      .filter((e) => e && pack.events[e.id] && e.text && !seen.has(e.id) && seen.add(e.id))
      .slice(0, 3)
      .map((e) => {
        const src = pack.events[e.id];
        // Links, times and outlet names come from the collected data, never from the model.
        return { text: String(e.text).replace(/\s+/g, ' ').trim().slice(0, 320), headline: src.title, ts: src.ts, url: src.url, outlets: src.outlets, official: src.official };
      });
    const summary = String(parsed.summary || '').replace(/\s+/g, ' ').trim().slice(0, 1200);
    if (!summary) throw new Error('Grok returned an empty summary');
    const titles = (Array.isArray(parsed.titles) ? parsed.titles : [])
      .filter((t) => t && pack.foreign[t.id] && t.en)
      .map((t) => [pack.foreign[t.id], String(t.en).replace(/\s+/g, ' ').trim().slice(0, 320)]);
    return { summary, events, titles, model, usage: j.usage || null };
  }
  throw new Error(err);
}

// Ask GitHub to start a workflow. Returns the HTTP status (204 means started) and, on refusal, GitHub's reason.
async function startWorkflow(env, file) {
  try {
    const res = await fetch(`https://api.github.com/repos/${env.GH_REPO}/actions/workflows/${file}/dispatches`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'cuba-situation-room-relay/1.0', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: 'main' }),
    });
    const note = res.ok ? '' : String((await res.json().catch(() => ({}))).message || '').slice(0, 160);
    return { status: res.status, note };
  } catch {
    return { status: 0, note: 'could not reach GitHub' };
  }
}

export class Hub {
  constructor(state, env) {
    this.storage = state.storage;
    this.env = env;
    this.planes = { now: 0, ac: [] };
    this.wantedAt = 0;
    this.wantedSaved = 0;
    this.pendingX = null;
    this.pendingBrief = null;
  }

  async fetch(request) {
    const url = new URL(request.url);
    // Cloudflare may put this object to sleep between requests, which empties its memory.
    // So what must outlive a nap is also written to its storage.
    if (url.pathname === '/cuba') {
      const now = Date.now();
      if (fromSite(request, this.env)) this.wantedAt = now;
      if (this.wantedAt === now && now - this.wantedSaved > 60000) {
        this.wantedSaved = now;
        await this.storage.put('wantedAt', now);
      }
      if (!this.planes.now) this.planes = (await this.storage.get('planes')) || this.planes;
      return json({ ...this.planes, ageMs: this.planes.now ? now - this.planes.now : null }, 5);
    }
    if (url.pathname === '/wanted') {
      const at = this.wantedAt || (await this.storage.get('wantedAt')) || 0;
      return json({ wanted: Date.now() - at < WANTED_MS });
    }
    if (url.pathname === '/ingest' && request.method === 'POST') {
      const token = this.env.INGEST_TOKEN;
      if (!token) return json({ error: 'The relay has no INGEST_TOKEN secret' }, 0, 503);
      if (request.headers.get('Authorization') !== `Bearer ${token}`) return json({ error: 'Wrong token' }, 0, 401);
      const body = await request.json().catch(() => null);
      if (!body || !Array.isArray(body.ac)) return json({ error: 'Expected {"ac": [...]}' }, 0, 400);
      this.planes = { now: Date.now(), ac: body.ac.slice(0, 800) };
      await this.storage.put('planes', this.planes);
      return json({ ok: true, count: this.planes.ac.length });
    }
    if (url.pathname === '/x') {
      const site = fromSite(request, this.env);
      const [x, a, g] = await Promise.all([this.xPosts(site), this.analystPosts(site), this.govPosts(site)]);
      return json({ ...x, analysts: a.analysts || [], analystsAt: a.fetched || null, analystError: a.error || '', gov: g.gov || [], strikes: g.strikes || [], govAt: g.fetched || null, govError: g.error || '', costs: { main: usd(x.usage), analysts: usd(a.usage), gov: usd(g.usage) } }, 60);
    }
    if (url.pathname === '/brief') return json(await this.brief(fromSite(request, this.env)), 60);
    if (url.pathname === '/tick') return json(await this.tick()); // reachable only from the timer below
    if (url.pathname === '/health') {
      const t = (await this.storage.get('trig')) || {};
      return json({ timer: this.env.GH_TOKEN && this.env.GH_REPO ? 'on' : 'off', collectStarted: t.collect || null, collectAnswer: t.collectAnswer ?? null, collectNote: t.collectNote || '', liveStarted: t.live || null, liveAnswer: t.liveAnswer ?? null, lastTick: t.tick || null });
    }
    return new Response('Use /cuba, /wanted, /x, /brief or /health', { status: 404 });
  }

  // The analysts' own posts, refreshed hourly while someone has the page open. This search is small and
  // cheap, so it has its own daily allowance and does not use up the main one.
  async analystPosts(mayRefresh) {
    const env = this.env;
    const ttl = setting(env.ANALYST_TTL_MIN, setting(env.X_TTL_MIN, 60)) * 60000;
    const dailyMax = setting(env.ANALYST_DAILY_MAX, 14);
    const cached = (await this.storage.get('xa')) || { at: 0, analysts: [] };
    const now = Date.now();
    if ((now - cached.at < ttl && cached.v === A_VERSION) || !mayRefresh || !env.XAI_API_KEY || dailyMax <= 0) return cached;
    const day = new Date(now).toISOString().slice(0, 10);
    const count = cached.day === day ? cached.count || 0 : 0;
    const total = (await this.storage.get('xTotal')) || 0;
    if (count >= dailyMax || total >= setting(env.X_TOTAL_MAX, 45)) return cached;
    this.pendingA ||= (async () => {
      const taken = { ...cached, v: A_VERSION, at: now, day, count: count + 1, error: '' };
      await this.storage.put('xa', taken);
      try {
        const got = await askAnalysts(env, null);
        // Posts found earlier stay for three days, so one empty answer does not blank the row.
        const byUrl = new Map([...(cached.analysts || []), ...got.analysts].filter((p) => now - Date.parse(p.ts) < 72 * 3600e3 && !/^RT @/i.test(p.text)).map((p) => [p.url, p]));
        const fresh = { ...taken, fetched: now, seen: got.seen, usage: got.usage, analysts: [...byUrl.values()].sort((x, y) => Date.parse(y.ts) - Date.parse(x.ts)).slice(0, 12) };
        await this.storage.put('xa', fresh);
        return fresh;
      } catch (e) {
        // A failed search costs nothing, so it does not use up the day's allowance and is tried again in 15 minutes.
        const failed = { ...taken, count, at: now - ttl + Math.min(ttl, 15 * 60000), error: String(e.message || e).slice(0, 160) };
        await this.storage.put('xa', failed);
        return failed;
      }
    })().finally(() => { this.pendingA = null; });
    return this.pendingA;
  }

  // Government accounts' posts about Cuba, refreshed every half hour while someone has the page open,
  // with a daily allowance of their own. Posts stay for 36 hours.
  async govPosts(mayRefresh) {
    const env = this.env;
    const ttl = setting(env.GOV_TTL_MIN, 30) * 60000;
    const dailyMax = setting(env.GOV_DAILY_MAX, 24);
    const cached = (await this.storage.get('xg')) || { at: 0, gov: [] };
    const now = Date.now();
    if ((now - cached.at < ttl && cached.v === G_VERSION) || !mayRefresh || !env.XAI_API_KEY || dailyMax <= 0) return cached;
    const day = new Date(now).toISOString().slice(0, 10);
    const count = cached.day === day ? cached.count || 0 : 0;
    if (count >= dailyMax) return cached;
    this.pendingG ||= (async () => {
      const taken = { ...cached, v: G_VERSION, at: now, day, count: count + 1, error: '' };
      await this.storage.put('xg', taken);
      try {
        const got = await askGov(env);
        const byUrl = new Map([...(cached.gov || []), ...got.gov].filter((p) => now - Date.parse(p.ts) < 36 * 3600e3).map((p) => [p.url, p]));
        // Strike reports stay for three days. One entry per place and target, the newest report of each.
        const byKey = new Map();
        for (const k of [...(cached.strikes || []), ...got.strikes].filter((k) => now - Date.parse(k.ts) < 72 * 3600e3).sort((x, y) => Date.parse(x.ts) - Date.parse(y.ts))) byKey.set(`${k.place}|${k.target.toLowerCase()}`, k);
        const fresh = { ...taken, fetched: now, seen: got.seen, usage: got.usage, gov: [...byUrl.values()].sort((x, y) => Date.parse(y.ts) - Date.parse(x.ts)).slice(0, 24), strikes: [...byKey.values()] };
        await this.storage.put('xg', fresh);
        return fresh;
      } catch (e) {
        const failed = { ...taken, count, at: now - ttl + Math.min(ttl, 15 * 60000), error: String(e.message || e).slice(0, 160) };
        await this.storage.put('xg', failed);
        return failed;
      }
    })().finally(() => { this.pendingG = null; });
    return this.pendingG;
  }

  async xPosts(mayRefresh) {
    const env = this.env;
    const ttl = setting(env.X_TTL_MIN, 60) * 60000;
    const dailyMax = setting(env.X_DAILY_MAX, 10);
    const totalMax = setting(env.X_TOTAL_MAX, 45);
    const cached = (await this.storage.get('x')) || { at: 0, outlets: [], officials: [], viral: [], ships: [] };
    const now = Date.now();
    if ((now - cached.at < ttl && cached.v === X_VERSION) || !mayRefresh) return cached;
    if (!env.XAI_API_KEY) return { ...cached, off: 'No Grok key is connected to the relay' };
    if (dailyMax <= 0 || totalMax <= 0) return { ...cached, off: 'X posts are switched off in the relay settings' };
    const day = new Date(now).toISOString().slice(0, 10);
    const count = cached.day === day ? cached.count || 0 : 0;
    const total = (await this.storage.get('xTotal')) || 0;
    if (total >= totalMax) return { ...cached, spent: true };
    if (count >= dailyMax) return { ...cached, capped: true };

    this.pendingX ||= (async () => {
      // Mark the refresh as taken before calling Grok, so parallel visitors do not each pay for one.
      const taken = { ...cached, at: now, day, count: count + 1, error: '' };
      await this.storage.put('x', taken);
      await this.storage.put('xTotal', total + 1);
      try {
        const fresh = { ...(await askGrok(env, cached.model)), v: X_VERSION, at: now, fetched: now, day, count: count + 1, error: '' };
        fresh.ships = mergeShipReports(cached.ships, fresh.ships, now);
        // The search sometimes comes back with nothing for a section that had posts an hour ago. Those
        // posts are kept while they are still inside the section's own time window.
        for (const [key, hours] of [['outlets', 24], ['officials', 24], ['viral', 10]]) {
          if (!fresh[key].length) fresh[key] = (cached[key] || []).filter((p) => now - Date.parse(p.ts) < hours * 3600e3);
        }
        await this.storage.put('x', fresh);
        return fresh;
      } catch (e) {
        // Keep the old posts, note the problem, and allow another try in 15 minutes. A failed search costs nothing.
        const failed = { ...taken, count, v: X_VERSION, at: now - ttl + Math.min(ttl, 15 * 60000), error: String(e.message || e).slice(0, 160) };
        await this.storage.put('x', failed);
        await this.storage.put('xTotal', total);
        return failed;
      }
    })().finally(() => { this.pendingX = null; });
    return this.pendingX;
  }

  // Called once a minute by Cloudflare's timer.
  async tick() {
    const env = this.env;
    const now = Date.now();
    const t = (await this.storage.get('trig')) || {};
    t.tick = now;
    if (env.GH_TOKEN && env.GH_REPO) {
      if (now - (t.collect || 0) >= 4.5 * 60000) {
        t.collect = now;
        ({ status: t.collectAnswer, note: t.collectNote } = await startWorkflow(env, 'collect.yml'));
      }
      const wantedAt = this.wantedAt || (await this.storage.get('wantedAt')) || 0;
      if (!this.planes.now) this.planes = (await this.storage.get('planes')) || this.planes;
      const watching = now - wantedAt < WANTED_MS;
      const feedSilent = now - this.planes.now > 90000;
      if (watching && feedSilent && now - (t.live || 0) >= 3 * 60000) {
        t.live = now;
        ({ status: t.liveAnswer, note: t.liveNote } = await startWorkflow(env, 'live.yml'));
      }
    }
    await this.storage.put('trig', t);
    return { ok: true };
  }

  async brief(mayRefresh) {
    const env = this.env;
    const ttl = setting(env.BRIEF_TTL_MIN, 30) * 60000;
    const dailyMax = setting(env.BRIEF_DAILY_MAX, 36);
    const totalMax = setting(env.BRIEF_TOTAL_MAX, 450);
    const cached = (await this.storage.get('brief')) || { at: 0, summary: '', events: [] };
    const now = Date.now();
    // An answer stored by an older version of this code lacks newer fields, so it is refreshed early.
    const current = cached.v === BRIEF_VERSION;
    if ((now - cached.at < ttl && current) || !mayRefresh) return cached;
    if (!env.XAI_API_KEY) return { ...cached, off: 'No Grok key is connected to the relay' };
    if (!env.NEWS_URL) return { ...cached, off: 'The relay does not know where the collected headlines are' };
    if (dailyMax <= 0 || totalMax <= 0) return { ...cached, off: 'The brief is switched off in the relay settings' };
    const day = new Date(now).toISOString().slice(0, 10);
    const count = cached.day === day ? cached.count || 0 : 0;
    const total = (await this.storage.get('briefTotal')) || 0;
    if (total >= totalMax) return { ...cached, spent: true };
    if (count >= dailyMax) return { ...cached, capped: true };

    this.pendingBrief ||= (async () => {
      const taken = { ...cached, v: BRIEF_VERSION, at: now, day, count: count + 1, error: '' };
      await this.storage.put('brief', taken);
      try {
        const news = await (await fetch(env.NEWS_URL, { headers: { 'User-Agent': 'cuba-situation-room-relay/1.0' } })).json();
        const newsAt = Date.parse(news.generatedAt) || 0;
        // Translations are kept for three days, so each run only pays for headlines it has not seen.
        const store = Object.fromEntries(Object.entries((await this.storage.get('titles')) || {}).filter(([, v]) => now - v.t < 3 * 864e5));
        const pack = briefPack(news.items || [], now, setting(env.BRIEF_MIN_OUTLETS, 3), new Set(Object.keys(store)));
        if (pack.headlines.length < 5) throw new Error('too few recent headlines to write from');
        await this.storage.put('briefTotal', total + 1); // counted only once a paid call is about to be made
        const answer = await askBrief(env, pack, cached.model);
        for (const [orig, en] of answer.titles) store[orig] = { en, t: now };
        const keep = Object.entries(store).sort((a, b) => b[1].t - a[1].t).slice(0, 900);
        await this.storage.put('titles', Object.fromEntries(keep));
        const fresh = { ...answer, v: BRIEF_VERSION, titles: keep.map(([orig, v]) => [orig, v.en]), at: now, written: now, newsAt, day, count: count + 1, error: '' };
        await this.storage.put('brief', fresh);
        return fresh;
      } catch (e) {
        const failed = { ...taken, v: BRIEF_VERSION, at: now - ttl + 10 * 60000, error: String(e.message || e).slice(0, 160) };
        await this.storage.put('brief', failed);
        return failed;
      }
    })().finally(() => { this.pendingBrief = null; });
    return this.pendingBrief;
  }
}

export default {
  fetch(request, env) {
    // The timer's own path is not for visitors.
    if (new URL(request.url).pathname === '/tick') return new Response('Not found', { status: 404 });
    return env.HUB.get(env.HUB.idFromName('main')).fetch(request);
  },
  scheduled(event, env, ctx) {
    ctx.waitUntil(env.HUB.get(env.HUB.idFromName('main')).fetch(new Request('https://relay.internal/tick', { method: 'POST' })));
  },
};
