// The Spanish of the site. i18n.js fetches this file only when Spanish is on, and explains how it is used.
//
// FORMS: sentences with numbers or names in them, one function each, called from the code by name.
// TEXT: fixed text, keyed by the English exactly as it is written in the code or in the HTML.
//
// Style: plain, direct Spanish that reads naturally in Cuba. Acronyms are spelled out where a reader
// first meets them. A report stays a report ("se reporta", "según reportes"), never a fact.
// Text that a source wrote (headlines, posts, market questions, FAA notices) is not translated here.

// ---------- helpers for the sentences below ----------

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const list = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`);
// Spaces inside a figure do not break across lines.
const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}\u00a0M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '')}\u00a0mil` : String(n));
// Sums of money to two figures, as the English page gives them: "$1.1 millones", "$868 mil".
const money = (n) => {
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}\u00a0${(n / 1e6).toFixed(1) === '1.0' ? 'millón' : 'millones'}`;
  return n >= 1e3 ? `$${Math.round(n / 1e3)}\u00a0mil` : `$${Math.round(n)}`;
};

const PLACE = {
  Havana: 'La Habana', 'Guantánamo Bay': 'Bahía de Guantánamo', 'Key West': 'Cayo Hueso', 'Grand Cayman': 'Gran Caimán',
  'Port-au-Prince': 'Puerto Príncipe', 'Great Inagua': 'Gran Inagua', Nassau: 'Nasáu',
};
const place = (en) => PLACE[en] || en;
const COUNTRY = { 'United States': 'Estados Unidos', 'United Kingdom': 'Reino Unido', Canada: 'Canadá', Germany: 'Alemania' };
const country = (en) => COUNTRY[en] || en;
const theCountry = (en) => (en === 'United Kingdom' ? 'el Reino Unido' : country(en)); // inside a sentence
const sentence = (text) => text.charAt(0).toUpperCase() + text.slice(1);
// Waters, as the weekly Navy tracker names them. With its article, for use after "en".
const REGION = {
  'Caribbean Sea': 'el mar Caribe', Caribbean: 'el Caribe', 'Western Atlantic': 'el Atlántico occidental', Atlantic: 'el Atlántico',
  'Gulf of America': 'el golfo de México', 'Gulf of Mexico': 'el golfo de México', Florida: 'la Florida', 'Key West': 'Cayo Hueso',
  'Puerto Rico': 'Puerto Rico', 'Guantanamo Bay': 'la bahía de Guantánamo', 'Guantánamo Bay': 'la bahía de Guantánamo',
};
const inRegion = (en) => REGION[en] || en;
const regionName = (en) => inRegion(en).replace(/^(el|la) /, '').replace(/^./, (c) => c.toUpperCase()); // standing alone
const COAST = { 'north coast of Cuba': 'la costa norte', 'south coast of Cuba': 'la costa sur' };
const DEPARTURE = { ordered: 'ordenada', authorized: 'autorizada' };
const TONGUE = { es: 'español', pt: 'portugués', fr: 'francés', it: 'italiano', de: 'alemán', ru: 'ruso', zh: 'chino' };
const ROLE = {
  'maritime patrol': 'patrulla marítima', 'signals intelligence': 'inteligencia de señales', 'surveillance drone': 'dron de vigilancia',
  drone: 'dron', 'high-altitude reconnaissance': 'reconocimiento a gran altitud', 'airborne radar': 'radar aerotransportado',
  'command post': 'puesto de mando', tanker: 'cisterna', 'heavy transport': 'transporte pesado', transport: 'transporte',
  'carrier delivery': 'enlace con portaaviones', bomber: 'bombardero', fighter: 'caza', attack: 'ataque', helicopter: 'helicóptero',
  tiltrotor: 'convertiplano', 'often US customs patrol': 'a menudo patrulla de aduanas de EE. UU.', 'often surveillance': 'a menudo vigilancia',
  'often government transport': 'a menudo transporte gubernamental', 'coast guard helicopter': 'helicóptero de la Guardia Costera',
  'coast guard transport': 'transporte de la Guardia Costera', 'coast guard patrol': 'patrulla de la Guardia Costera',
};
const FAA = 'FAA (Administración Federal de Aviación de Estados Unidos)';
const reroutes = (n) => (n === 1 ? 'un cambio de ruta de vuelo' : `${n} cambios de ruta de vuelo`);
const reroutesCounted = (n) => count(n, 'cambio de ruta de vuelo', 'cambios de ruta de vuelo');
// "Base de la Fuerza Aérea MacDill" takes its article inside a sentence.
const theBase = (name) => (/^(Base|Estación) /.test(name) ? `la ${name}` : name);
const militaryOfUS = (n) => count(n, 'aeronave militar de Estados Unidos', 'aeronaves militares de Estados Unidos');

export const FORMS = {
  // ---------- shared ----------
  // The age arrives as "5 min", "3 h" or "2 d". Days are written out, since "hace 2 d" does not read as days.
  ago: (age) => `hace ${String(age).replace(/^(\d+) d$/, (m, n) => (n === '1' ? '1 día' : `${n} días`))}`,
  havanaTime: (when) => `${when}, hora de La Habana`,
  compass: (point) => ({ SW: 'SO', W: 'O', NW: 'NO' })[point] || point,
  money,
  // "KC-135, tanker" in aircraft.js
  role: (en) => {
    const [name, ...rest] = en.split(', ');
    const what = rest.join(', ');
    return [name.replace(' or ', ' o '), ROLE[what] || what].filter(Boolean).join(', ');
  },
  // A report that names no ship describes one instead ("unnamed US Navy warship"). Its kind is shown beside it.
  shipName: (name) => (/^(uss|usns|uscgc)\s/i.test(name) ? name : 'Buque sin nombre'),

  // ---------- the rules (watch.js) ----------
  // ships and aircraft
  insideHead: (n) => `${count(n, 'aeronave militar de EE. UU.', 'aeronaves militares de EE. UU.')} dentro del espacio aéreo cubano`,
  insideWhy: (n) => `${n === 1 ? '1 aeronave militar de Estados Unidos está' : `${n} aeronaves militares de Estados Unidos están`} dentro del espacio aéreo cubano, lejos de la base de Estados Unidos en la bahía de Guantánamo.`,
  combatHead: (n) => `${n} aeronaves de combate de EE. UU. cerca de Cuba`,
  combatWhy: (n) => `${n} aeronaves de combate de Estados Unidos están a menos de 100 millas náuticas de la costa cubana.`,
  eyesHead: (n) => `${count(n, 'avión de vigilancia o cisterna de EE. UU.', 'aviones de vigilancia o cisterna de EE. UU.')} cerca de Cuba`,
  eyesWhy: (n) => `${n === 1 ? '1 avión de vigilancia o cisterna de Estados Unidos está' : `${n} aviones de vigilancia o cisterna de Estados Unidos están`} a menos de 150 millas náuticas de la costa cubana.`,
  surgeHead: (n) => `${n} cisternas hoy, un repunte`,
  surgeWhy: (n) => `Hoy se vieron ${n} aviones cisterna de Estados Unidos entre la Florida y el sur del Caribe, lo que cuenta como un repunte.`,
  shipsInRegion: (ships, region) => `${ships} en ${inRegion(region)}`,
  trackerNames: (ships, region) => `El informe semanal de la flota de la Marina de Estados Unidos nombra a ${ships} en ${inRegion(region)}.`,
  manyHead: (n) => `${n} aeronaves militares de EE. UU. a la vista`,
  manyWhy: (n, usual) => `Hay ${n} aeronaves militares de Estados Unidos a la vista, frente a ${usual} habituales.`,
  // away: how many are in view away from their home base. home: how many are at it.
  inViewNow: (away, home, base, town) => {
    if (!away && !home) return 'No hay aeronaves militares de Estados Unidos a la vista entre la Florida y Jamaica.';
    if (!home) return `Hay ${militaryOfUS(away)} a la vista entre la Florida y Jamaica.`;
    if (!away) return `Hay ${militaryOfUS(home)} a la vista, ${home === 1 ? 'en su base' : 'todas en su base'}, ${theBase(base)}, en ${town}, no cerca de Cuba.`;
    return `Hay ${militaryOfUS(away)} a la vista entre la Florida y Jamaica, y ${home} más en su base, ${theBase(base)}, en ${town}.`;
  },
  insideCalls: (calls) => `Dentro del espacio aéreo cubano: ${calls}.`,
  eyesCalls: (calls) => `A menos de 150 millas náuticas de la costa: ${calls}.`,
  usualCount: (days, value) => `Cantidad habitual de aeronaves militares ${days === 1 ? 'en el último día' : `en los últimos ${days} días`}: ${value}.`,
  // airspace
  faaReroutes: (n) => `La ${FAA} tiene ${reroutes(n)} en vigor alrededor de la Florida por "operaciones especiales"`,
  faaHasReroutes: (n, where) => `La ${FAA} tiene ${reroutes(n)} en vigor ${where === 'in' ? 'en' : 'alrededor de'} la Florida por "operaciones especiales".`,
  reroutesSpecial: (n) => `${reroutesCounted(n)} por "operaciones especiales"`,
  reroutesNotCounted: (n) => `${reroutesCounted(n)} en la Florida, sin contar`,
  vipSetsAside: (where) => `Hay una restricción por un viaje VIP en vigor en ${where}, así que los cambios de ruta no se cuentan.`,
  civilOver: (n, share, usual) => `${n === 0 ? 'No hay ninguna aeronave civil' : n === 1 ? 'Hay 1 aeronave civil' : `Hay ${n} aeronaves civiles`} sobre Cuba ahora${share != null ? `, el ${share}% de las ${usual} habituales` : ''}.`,
  trafficShare: (share) => `Tráfico aéreo sobre Cuba al ${share}% de lo habitual`,
  noticesNameCuba: (n) => `${n === 1 ? '1 aviso de seguridad de Estados Unidos a las aerolíneas menciona' : `${n} avisos de seguridad de Estados Unidos a las aerolíneas mencionan`} a Cuba.`,
  flightsStopped: (usual) => `En 24 horas no se ha visto ningún vuelo de aerolíneas de Estados Unidos rumbo a Cuba. Lo habitual son ${usual} al día.`,
  flightsMissingHead: (n) => (n === 1 ? 'Falta hoy 1 vuelo regular a La Habana' : `Faltan hoy ${n} vuelos regulares a La Habana`),
  flightsMissing: (n, names) => `${n === 1 ? 'Un vuelo regular a La Habana no ha aparecido' : `${n} vuelos regulares a La Habana no han aparecido`} hoy: ${names}.`,
  lastFlightIn: (name, airport, when) => `Último vuelo de una aerolínea de Estados Unidos visto rumbo a Cuba: ${name} a ${place(airport)}, ${when}.`,
  // officials, diplomacy, inside Cuba
  statementsInNews: (n) => (n === 1 ? '1 declaración oficial en las noticias' : `${n} declaraciones oficiales en las noticias`),
  advisoryChangedTo: (date, level) => `La alerta de viaje de Estados Unidos cambió el ${date} y está en el nivel ${level} de 4.`,
  advisoryUnchanged: (level) => `La alerta de viaje de Estados Unidos sigue sin cambios en el nivel ${level} de 4.`,
  advisoryChanged: (date) => `La alerta de viaje de Estados Unidos cambió por última vez el ${date}. El nivel 4 significa "no viajar".`,
  avoidAllTravel: (countries) => `${list(countries.map(country))}: evitar todo viaje`,
  adviseAgainst: (countries, fresh) => `${sentence(list(countries.map(theCountry)))} ${countries.length === 1 ? 'desaconseja' : 'desaconsejan'} todo viaje a Cuba${fresh ? '; el consejo cambió en los últimos tres días' : ''}.`,
  connectivityAt: (pct) => `La conectividad a internet está al ${pct}% de lo normal.`,
  internetAt: (pct) => `Internet en Cuba al ${pct}% de lo normal`,
  // markets. The question is Polymarket's own, in English.
  marketHead: (pct, question) => `${pct}: ${question} (en inglés)`,
  bettorsPut: (question, pct, change, before) => `Los apostadores ponen "${question}" (en inglés) en ${pct}${change ? `, ${change > 0 ? 'por encima' : 'por debajo'} del ${before} de hace un día` : ''}.`,
  upFrom: (up, before) => `${up ? 'Subió' : 'Bajó'} desde el ${before} de hace un día.`,
  betAtPolymarket: (volume) => `En Polymarket se han apostado ${money(volume)} a esta pregunta.`,
  exactFigure: (figure) => `La cifra exacta es ${figure}%, por debajo del 15% que cuenta como inusual.`,
  oddsWent: (question, from, to) => `En una hora, la probabilidad de "${question}" (en inglés) pasó del ${from} al ${to}.`,
  // the level
  attackInProgress: (n) => `${count(n, 'medio reporta', 'medios reportan')} un ataque en curso.`,
  atAlarm: (n, names) => `${count(n, 'señal de alerta', 'señales de alerta')} en nivel de alarma: ${names}.`,
  unusualSigns: (n, names) => `${n === 1 ? '1 señal de alerta es inusual' : `${n} señales de alerta son inusuales`}: ${names}. Ninguna en nivel de alarma.`,

  // ---------- the level block ----------
  moreUnusual: (n) => (n === 1 ? '1 señal de alerta más es inusual' : `${n} señales de alerta más son inusuales`),
  newsChecked: (when) => (when ? ` · noticias revisadas ${when} · ` : ' · noticias aún sin revisar · '),
  headlinesStale: (when) => `Los titulares se recogieron por última vez ${when}. Falta todo lo posterior, así que la cronología y el nivel pueden estar desactualizados.`,

  // ---------- posts from X ----------
  views: (n) => ` · ${compact(n)}\u00a0${n === 1 ? 'vista' : 'vistas'}`,
  translatedFrom: (code) => `Traducido del ${TONGUE[code] || 'idioma original'} al inglés por IA. Ver original`,
  xOff: (why) => `desactivado: ${why}.`,
  xUpdated: (when, extra) => `actualizado ${when}.${extra}`,

  // ---------- ships and aircraft beside the map ----------
  shipReported: (reports, when) => (reports > 1 ? `${reports} reportes, el último ${when}` : `reportado ${when}`),
  drawnWithin: (nm) => `Dibujado a unas ${nm} millas náuticas de donde lo sitúa el reporte más preciso.`,
  alsoInTracker: (day, region) => `También lo nombra el informe semanal de la flota del ${day}, en ${inRegion(region)}.`,
  morePosts: (n) => (n === 1 ? '1 publicación más' : `${n} publicaciones más`),
  trackerBrief: (day, region) => `Informe semanal de la flota, ${day} · ${regionName(region)}`,
  trackerOf: (date) => `Informe del ${date}`,
  troops: (n) => `${n} efectivos`,
  photoOfType: (title) => `Foto de un ${title}`,
  photoTypeCredit: (title) => `${title}. Foto del tipo, tomada de Wikipedia, no de esta aeronave en particular. Haz clic para ver el artículo y el crédito de la foto.`,
  outlineOfClass: (cls) => `Silueta de la clase: ${cls}. No hay foto de este buque en particular.`,
  photoOf: (title) => `Foto de ${title}`,
  photoShipCredit: (title) => `${title}. Foto del artículo de Wikipedia sobre este mismo buque. Haz clic para ver el artículo y el crédito de la foto.`,
  typeCode: (type) => `Tipo ${type}`,
  typeWhere: (n, home, town) => (!home ? `${n} a la vista` : home < n ? `${n} a la vista, ${home} de ellos en su base en ${town}` : `${n} en su base en ${town}`),
  upToEach: (troops, missiles) => `Hasta ${troops ? `${troops} efectivos` : `${missiles} misiles`} cada uno.`,
  basedAt: (base, town) => `Este tipo tiene su base en ${theBase(base)}, en ${town}.`,

  // ---------- markets ----------
  yesMeans: (day) => `"Sí" significa un ataque de Estados Unidos con drones, misiles o aviones en suelo cubano, anunciado o reportado de forma creíble antes de que termine el ${day}.`,
  betVolume: (day, all) => `${day} apostados en el último día, ${all} en total.`,
  pointsInDay: (arrow, change, shown) => `${arrow} ${change === 1 ? '1 punto' : `${shown} puntos`} en un día`,
  closesOn: (day, volume) => `Cierra el ${day}. ${volume}`,
  chanceOfYes: (question) => `${question} Probabilidad del sí`,
  byDate: (date) => `al ${date}`,
  oddsMoved: (up, from, to, question) => `La probabilidad ${up ? 'subió' : 'bajó'} del ${from} al ${to} en una hora: ${question}`,

  // ---------- warning signs ----------
  staleReading: (when) => `No se pudo leer ahora mismo. Se muestra la lectura del ${when}.`,
  outletsList: (n, names) => `${count(n, 'medio', 'medios')}: ${names}`,
  tankersToday: (tankers, transports) => `Hoy se ${tankers + transports === 1 ? 'vio' : 'vieron'} ${count(tankers, 'avión cisterna', 'aviones cisterna')} y ${count(transports, 'avión de transporte', 'aviones de transporte')}. Los aviones cisterna y de transporte se concentran antes de una operación.`,
  usualTankers: (usual) => `Lo habitual ${usual === 1 ? 'es 1 cisterna' : `son ${usual} cisternas`} al día. El triple de eso, con un mínimo de 6, cuenta como repunte.`,
  countingStarted: (day) => `El conteo empezó el ${day}. Muy reciente para comparar: hasta que haya un día habitual, 10 o más cisternas en un día cuentan como repunte.`,
  trackerNamesShips: (day, ships) => `El informe semanal de la flota del ${day} nombra ${count(ships.length, 'buque', 'buques')} en aguas cercanas: ${list(ships)}. `,
  reroutesInto: (n, towns) => `${reroutesCounted(n)} ${towns.length ? `hacia ${list(towns)}` : 'alrededor de la Florida'}.`,
  inForceUntil: (when, longer) => ` En vigor hasta el ${when}, hora de La Habana${longer ? ', y puede prorrogarse' : ''}.`,
  sinceDate: (date) => `desde el ${date}`,
  newSince: (when) => `Nuevo ${when}.`,
  levelOf4: (level, how) => `Nivel ${level} de 4${how ? `, salida de la embajada ${DEPARTURE[how] || how}` : ''}`,
  countryRank: (name, rank) => `${{ 'United States': 'EE. UU.' }[name] || country(name)} ${rank}`,
  adviceScale: (ranks) => `Consejos de viaje en una escala de 4: ${ranks}.`,
  nOf4: (n) => `${n} de 4`,
  changedOn: (date) => `cambió el ${date}`,
  fourSteps: (steps) => `Cuatro escalones: ${steps}. Los consejos actuales tratan sobre todo de la escasez y los apagones. Lo que hay que vigilar es un paso al último escalón, o una orden de salida para el personal de la embajada de Estados Unidos.`,
  flightsSeenToday: (seen, of) => `${seen} de ${of} vuelos regulares vistos hoy`,
  flewYesterday: (flew, of) => `${flew} de ${of} vuelos regulares volaron ayer`,
  inCubaNow: (names) => `En Cuba ahora: ${names}.`,
  nextDue: (name, time) => `Próximo: ${name}, sobre las ${time}, hora de La Habana.`,
  missingToday: (names) => `${names.includes(', ') ? 'Faltan' : 'Falta'} hoy: ${names}.`,

  // ---------- the flights section ----------
  // These follow a large figure: "0 aviones comerciales...", "6/7 vuelos regulares...".
  statInCuba: (flights) => `en Cuba ahora: ${flights.map(([name, time]) => `${name} desde las ${time}`).join(', ')}`,
  statOvernight: (time) => `aviones comerciales de EE. UU. en Cuba ahora. Es normal de noche: el último suele salir sobre las ${time}.`,
  statMissing: (names) => `${names.includes(', ') ? 'faltan' : 'falta'} hoy: ${names}`,
  statNext: (name) => `próximo: ${name}`,
  todayInHavana: (day) => `Hoy en hora de La Habana, ${day}`,
  // day is null for today. kind: seen, miss, due or none.
  dotText: (name, day, kind, time) => `${name}, ${day || 'hoy'}: ${kind === 'seen' ? `salió del seguimiento a las ${time}` : kind === 'miss' ? 'no visto' : kind === 'due' ? 'pendiente' : 'sin vigilar a esa hora'}.`,

  // ---------- timeline ----------
  showAllEvents: (n) => `Ver los ${n} eventos`,
  officialAnd: (others) => `Fuente oficial${others > 0 ? ` y ${count(others, 'medio', 'medios')}` : ''}`,
  outletCount: (n) => count(n, 'medio', 'medios'),

  // ---------- the map ----------
  nm: (n) => `${n} mn`,
  positionFrom: (how) => `Posición: ${how}.`,
  overPlace: (where) => `sobre ${where}`,
  nmFromPlace: (nm, point, where) => `${nm} mn al ${point} de ${where}`,
  feet: (n) => `${n} pies`,
  knots: (n) => `${n} nudos`,
  squawkNote: (code, what) => `Código transpondedor ${code}, ${what}`,
  militaryOther: (military, other) => `${count(military, 'militar', 'militares')}, ${count(other, 'otra', 'otras')}`,
  snapshotLiveSoon: (min) => `Captura de aeronaves de hace ${min} min. Las posiciones en vivo empiezan en uno o dos minutos y siguen mientras esta página esté abierta.`,
  snapshotNoRelay: (min, error) => `Captura de aeronaves de hace ${min} min. El servidor intermedio en vivo no responde (${error}).`,
  snapshotOld: (min) => `Captura de aeronaves de hace ${min} min.`,
  civilHidden: (n) => `No se ve ninguna aeronave militar, de matrícula cubana o en emergencia. ${n === 1 ? '1 aeronave civil está oculta' : `${n} aeronaves civiles están ocultas`} en esta lista.`,
  relayTimedOut: (who) => `${who} no respondió a tiempo`,
  relayAllowance: (who) => `${who}: se agotó la cuota diaria para tu red`,
  shipTip: (name, reports, quote, area, nm) =>
    `${name}. ${reports > 1 ? `${reports} reportes. El más preciso: ` : 'Reportado: '}"${quote}". Sin seguimiento: dibujado ${area ? `en algún punto de ${COAST[area] || area}` : `a unas ${nm} millas náuticas`}.`,
  andMore: (n) => ` y ${n} más`,

  // ---------- charts ----------
  eventN: (n, title) => `Evento ${n}: ${title}`,
  barTip: (day, counts) => ` ${day}${counts ? `. ${counts.map(([name, n]) => `${name}: ${n}`).join(', ')}` : ''}`,
  chartSummary: (label, last, low, high) => `${label}. Último ${last}, mínimo ${low}, máximo ${high}.`,
  sparkSummary: (label, low, high, now) => `${label} Mínimo ${low}, máximo ${high}, ahora ${now}.`,

  // ---------- the method page ----------
  sourcesAnswered: (ok, all, when) => `${ok} de ${all} fuentes respondieron en la última recolección, ${when}.`,
  lastWorked: (when) => `. Funcionó por última vez ${when}`,
};

export const TEXT = {
  // ---------- the watch page (index.html) ----------
  'Cuba attack watch': 'Vigilancia de ataque a Cuba',
  'Tracks signs of a United States attack on Cuba from public sources: posts from news outlets and officials on X, prediction markets, a timeline of confirmed events, and a map of aircraft and reported ship positions.':
    'Sigue las señales de un ataque de Estados Unidos a Cuba a partir de fuentes públicas: publicaciones de medios y autoridades en X, mercados de predicción, una cronología de eventos confirmados y un mapa de aeronaves y de posiciones reportadas de buques.',
  Map: 'Mapa',
  'Map of aircraft and reported ship positions around Cuba': 'Mapa de aeronaves y de posiciones reportadas de buques alrededor de Cuba',
  'Signs of a United States attack on Cuba, from public sources.': 'Señales de un ataque de Estados Unidos a Cuba, según fuentes públicas.',
  Page: 'Página',
  Havana: 'La Habana',
  Timeline: 'Cronología',
  Source: 'Fuente',
  Sources: 'Fuentes',
  'Sources and method': 'Fuentes y método',
  'Attack watch level': 'Nivel de vigilancia de ataque',
  'Reading…': 'Leyendo…',
  'Why the level is what it is': 'Por qué el nivel es el que es',
  'On X': 'En X',
  'Looking for the latest posts. This can take a minute.': 'Buscando las últimas publicaciones. Puede tardar un minuto.',
  'Top analyst': 'Analista destacado',
  'Prediction markets': 'Mercados de predicción',
  'Odds from real-money bets on Polymarket.': 'Probabilidades según apuestas con dinero real en Polymarket.',
  'Time range': 'Período',
  'No open market on this found.': 'No se encontró ningún mercado abierto sobre esto.',
  'Aircraft and ships': 'Aeronaves y buques',
  'Loading aircraft data…': 'Cargando datos de aeronaves…',
  'Map legend': 'Leyenda del mapa',
  'Emergency code': 'Código de emergencia',
  'Military aircraft': 'Aeronave militar',
  'Cuban-registered': 'Matrícula cubana',
  Civil: 'Civil',
  'US airline, to or from Cuba': 'Aerolínea de EE. UU., hacia o desde Cuba',
  'Ship, as reported': 'Buque, según reportes',
  'US forces seen or reported': 'Fuerzas de Estados Unidos vistas o reportadas',
  'About this list': 'Sobre esta lista',
  "Descriptions and figures are published facts about each class or type, not what a given ship or aircraft carries today. A ship has a photo only when the report names it and the photo is of that ship; otherwise an outline of its class is shown. Aircraft photos show the type, not the particular aircraft. Ships are not tracked: each position comes from the words of a post or report, and ships from the weekly Navy tracker are listed without one. Military aircraft flying with transponders off do not appear. In a ship's name, USS stands for United States Ship, a commissioned Navy warship, and USNS for United States Naval Ship, a Navy ship with a mostly civilian crew.":
    'Las descripciones y las cifras son datos publicados sobre cada clase o tipo, no lo que lleva hoy un buque o una aeronave en particular. Un buque tiene foto solo cuando el reporte lo nombra y la foto es de ese buque; si no, se muestra una silueta de su clase. Las fotos de aeronaves muestran el tipo, no la aeronave en particular. A los buques no se les da seguimiento: cada posición sale de las palabras de una publicación o de un reporte, y los buques del informe semanal de la flota aparecen en la lista sin posición. Las aeronaves militares que vuelan con el transpondedor apagado no aparecen. En el nombre de un buque, USS quiere decir United States Ship (buque de Estados Unidos), un buque de guerra en servicio de la Marina, y USNS quiere decir United States Naval Ship (buque naval de Estados Unidos), un buque de la Marina con tripulación mayormente civil. Las citas de los reportes se muestran como las escribió la fuente, por lo general en inglés.',
  'Strategic sites on the map': 'Sitios estratégicos en el mapa',
  "Places public reporting names when it discusses Cuba's military. Marked does not mean targeted. Tap one to find it on the map.":
    'Lugares que los reportes públicos nombran cuando hablan de las fuerzas armadas de Cuba. Que estén marcados no quiere decir que sean un objetivo. Toca uno para encontrarlo en el mapa.',
  'Fixed sites on the map': 'Sitios fijos en el mapa',
  'US base': 'Base de EE. UU.',
  'Cuban military airfield': 'Aeródromo militar cubano',
  'Naval base or port': 'Base naval o puerto',
  'Listening or radar site': 'Sitio de escucha o de radar',
  'Fuel and power': 'Combustible y electricidad',
  'show sites': 'mostrar sitios',
  'All aircraft': 'Todas las aeronaves',
  'include civil': 'incluir civiles',
  Callsign: 'Indicativo',
  Type: 'Tipo',
  Feet: 'Pies',
  Knots: 'Nudos',
  Position: 'Posición',
  'Waiting for aircraft data.': 'Esperando datos de aeronaves.',
  'Aircraft positions come from ADS-B (Automatic Dependent Surveillance-Broadcast), the signal aircraft transmit about themselves. Aircraft with transponders off do not appear. Distances are in nautical miles (nm), heights in feet (ft) and speeds in knots. The rings on the map mark 100, 200 and 300 nautical miles from Havana.':
    'Las posiciones de las aeronaves vienen de ADS-B (Automatic Dependent Surveillance-Broadcast, vigilancia dependiente automática por radiodifusión), la señal que las aeronaves transmiten sobre sí mismas. Las aeronaves con el transpondedor apagado no aparecen. Las distancias están en millas náuticas (mn), las alturas en pies y las velocidades en nudos. Los anillos del mapa marcan 100, 200 y 300 millas náuticas desde La Habana.',
  'Which reports to show': 'Qué reportes mostrar',
  'Warning sign': 'Señal de alerta',
  'Warning signs': 'Señales de alerta',
  'What changed before earlier US operations.': 'Lo que cambió antes de operaciones anteriores de Estados Unidos.',
  'How each is judged': 'Cómo se evalúa cada una',
  'US airliners in Havana': 'Aviones comerciales de EE. UU. en La Habana',
  'An attack is unlikely while American airliners and their crews are in Cuba. These are the regular Miami to Havana flights.':
    'Un ataque es poco probable mientras haya aviones comerciales estadounidenses y sus tripulaciones en Cuba. Estos son los vuelos regulares de Miami a La Habana.',
  'More markets': 'Más mercados',
  'More posts from X': 'Más publicaciones de X',
  'Going viral on X in the past 10 hours': 'Viral en X en las últimas 10 horas',
  Officials: 'Autoridades',
  'Officials and reporters on X': 'Autoridades y periodistas en X',
  'Built from public sources by automated rules. No person checks this page, and it can be wrong or late.':
    'Hecha con fuentes públicas mediante reglas automáticas. Ninguna persona revisa esta página, y puede estar equivocada o atrasada.',

  // ---------- the method page (method.html) ----------
  'How Cuba attack watch decides its status: the rules for each level and warning sign, what counts as confirmed, where the data comes from and what the page cannot see.':
    'Cómo decide su nivel Vigilancia de ataque a Cuba: las reglas de cada nivel y de cada señal de alerta, qué cuenta como confirmado, de dónde vienen los datos y qué no puede ver la página.',
  'Back to the watch': 'Volver a la página principal',
  'How this page decides': 'Cómo decide esta página',
  'The level at the top of the watch is worked out by fixed rules, in your browser, from the data below. No person sets it and no AI sets it. The same inputs always give the same answer, and the rules are all on this page.':
    'El nivel que aparece arriba en la página principal se calcula con reglas fijas, en tu navegador, a partir de los datos que se describen abajo. No lo fija ninguna persona ni ninguna IA (inteligencia artificial). Los mismos datos dan siempre la misma respuesta, y todas las reglas están en esta página.',
  Status: 'Estado',
  'Status levels': 'Niveles',
  Level: 'Nivel',
  When: 'Cuándo',
  '"Reported under way" needs three or more separate outlets, or an official source, with a headline that states strikes, bombing or a landing as a fact. Headlines that hedge (fears, could, plans, warns, drill) do not count.':
    '"Se reporta un ataque en curso" requiere tres o más medios distintos, o una fuente oficial, con un titular que afirme como un hecho ataques, bombardeos o un desembarco. Los titulares que no lo afirman (temores, podría, planes, advierte, simulacro) no cuentan.',
  'Six warning signs decide the level. Each reads As usual, Unusual or Alarm. A report can move one to Unusual when two separate outlets carry it. Alarm needs a confirmed report: three outlets or an official source. A sign that compares with a usual day reads Too new to judge until the page has a day of its own counts. That reading counts as usual for the level.':
    'Seis señales de alerta deciden el nivel. Cada una marca "Lo habitual", "Inusual" o "Alarma". Un reporte puede pasar una a "Inusual" cuando lo publican dos medios distintos. "Alarma" requiere un reporte confirmado: tres medios o una fuente oficial. Una señal que se compara con un día habitual marca "Muy reciente para juzgar" hasta que la página tiene un día de conteos propios. Esa lectura cuenta como habitual para el nivel.',
  Unusual: 'Inusual',
  Alarm: 'Alarma',
  'Ships and aircraft': 'Buques y aeronaves',
  'A surveillance or tanker aircraft within 150 nautical miles of the Cuban coast. Or military aircraft at 1.5 times the usual count, with at least eight. Or a report of warship movement in the past day. Or a tanker surge: 10 or more different tankers seen in a day between Florida and the southern Caribbean, or three times the usual number with at least 6. Or the weekly Navy tracker naming an aircraft carrier or amphibious assault ship in the Caribbean or off Florida.':
    'Un avión de vigilancia o un avión cisterna a menos de 150 millas náuticas de la costa cubana. O aeronaves militares en 1.5 veces la cantidad habitual, con un mínimo de ocho. O un reporte de movimiento de buques de guerra en el último día. O un repunte de aviones cisterna: 10 o más cisternas distintos vistos en un día entre la Florida y el sur del Caribe, o el triple de la cantidad habitual con un mínimo de 6. O que el informe semanal de la flota de la Marina de Estados Unidos nombre un portaaviones o un buque de asalto anfibio en el Caribe o frente a la Florida.',
  'A military aircraft inside Cuban airspace, away from the US base at Guantánamo Bay. Or four or more combat aircraft within 100 nautical miles of the coast.':
    'Una aeronave militar dentro del espacio aéreo cubano, lejos de la base de Estados Unidos en la bahía de Guantánamo. O cuatro o más aeronaves de combate a menos de 100 millas náuticas de la costa.',
  Airspace: 'Espacio aéreo',
  'A report in the past day of rerouted, cancelled or suspended flights, or an airspace notice. Or two regular Havana flights missing in one day. Or no US airline flight seen heading into Cuba for 24 hours, where two or more a day is usual. Or an FAA (Federal Aviation Administration) route advisory in force that gives "special operations" as its reason, unless a VIP flight restriction is in force in Florida at the same time. Or a US security notice to airlines that names Cuba. Or civil traffic over Cuba below 60% of usual.':
    'Un reporte en el último día de vuelos desviados, cancelados o suspendidos, o de un aviso sobre el espacio aéreo. O que falten dos vuelos regulares a La Habana en un mismo día. O que en 24 horas no se vea ningún vuelo de aerolíneas de Estados Unidos rumbo a Cuba, cuando lo habitual son dos o más al día. O un aviso de rutas de la FAA (Administración Federal de Aviación de Estados Unidos) en vigor que dé como motivo "operaciones especiales", salvo que al mismo tiempo haya en vigor en la Florida una restricción de vuelo por un viaje VIP. O un aviso de seguridad de Estados Unidos a las aerolíneas que mencione a Cuba. O tráfico civil sobre Cuba por debajo del 60% de lo habitual.',
  'A confirmed report that airspace is closed or all flights halted. Or a US security notice that prohibits flights in Cuban airspace. Or civil traffic over Cuba below 30% of usual.':
    'Un reporte confirmado de que el espacio aéreo está cerrado o de que todos los vuelos están detenidos. O un aviso de seguridad de Estados Unidos que prohíba los vuelos en el espacio aéreo cubano. O tráfico civil sobre Cuba por debajo del 30% de lo habitual.',
  "A statement by or about officials carried by two outlets in the past day. Or a new item from an official source or an official's account in the past day. Or the US travel advisory at level 3. Or the advisory saying the departure of embassy staff is authorized.":
    'Una declaración de autoridades o sobre ellas publicada por dos medios en el último día. O un elemento nuevo de una fuente oficial o de la cuenta de una autoridad en el último día. O la alerta de viaje de Estados Unidos en nivel 3. O que la alerta diga que se autoriza la salida del personal de la embajada.',
  'An order or call to leave Cuba, a "do not travel" notice, an ultimatum or a declaration of war. Or the US travel advisory at level 4. Or the advisory saying the departure of embassy staff is ordered.':
    'Una orden o un llamado a salir de Cuba, un aviso de "no viajar", un ultimátum o una declaración de guerra. O la alerta de viaje de Estados Unidos en nivel 4. O que la alerta diga que se ordena la salida del personal de la embajada.',
  'Diplomacy and travel advice': 'Diplomacia y consejos de viaje',
  'A report in the past two days of diplomats withdrawn, expelled or recalled, new sanctions, or an emergency session of the United Nations Security Council. Or the United Kingdom, Canada or Germany advising against all travel to Cuba.':
    'Un reporte en los últimos dos días de diplomáticos retirados, expulsados o llamados a consultas, de nuevas sanciones o de una sesión de emergencia del Consejo de Seguridad de las Naciones Unidas. O que el Reino Unido, Canadá o Alemania desaconsejen todo viaje a Cuba.',
  'A confirmed report of an embassy closing or evacuating, or of relations broken off. Or one of those three governments moving to "avoid all travel" in the past three days.':
    'Un reporte confirmado del cierre o la evacuación de una embajada, o de la ruptura de relaciones. O que uno de esos tres gobiernos haya pasado a "evitar todo viaje" en los últimos tres días.',
  'Inside Cuba': 'Dentro de Cuba',
  'Internet connectivity below 90% of normal. Or a report of a nationwide blackout, maximum alert, curfew, sirens or evacuation.':
    'Conectividad a internet por debajo del 90% de lo normal. O un reporte de un apagón nacional, alerta máxima, toque de queda, sirenas o evacuación.',
  'Internet connectivity below 60% of normal. Or confirmed general mobilisation, martial law or a declared state of war.':
    'Conectividad a internet por debajo del 60% de lo normal. O movilización general confirmada, ley marcial o un estado de guerra declarado.',
  Markets: 'Mercados',
  'The main strike market at 15% or more, or moving 5 points or more in a day, or any of the three charted markets moving 5 points or more within one hour in the past 6 hours.':
    'El mercado principal sobre un ataque en 15% o más, o con un movimiento de 5 puntos o más en un día, o cualquiera de los tres mercados de los gráficos con un movimiento de 5 puntos o más dentro de una hora en las últimas 6 horas.',
  'The main strike market at 50% or more, or rising 20 points or more in a day, or a charted market rising 15 points or more within one hour in the past 6 hours.':
    'El mercado principal sobre un ataque en 50% o más, o con una subida de 20 puntos o más en un día, o uno de los mercados de los gráficos con una subida de 15 puntos o más dentro de una hora en las últimas 6 horas.',
  'The page shows a seventh tile, US airliners. It is not counted on its own: the same flight count is part of Airspace, as the table says.':
    'La página muestra una séptima ficha, Aviones comerciales de EE. UU. No se cuenta por separado: el mismo conteo de vuelos forma parte de Espacio aéreo, como dice la tabla.',
  '"Usual" is the middle value of readings from the past seven days. The page needs a full day of readings before it compares anything with usual. This site began collecting in late December 2026, during the crisis, so "usual" means usual for this period and not for a calm year.':
    '"Habitual" es el valor central (la mediana) de las lecturas de los últimos siete días. La página necesita un día completo de lecturas antes de comparar algo con lo habitual. Este sitio empezó a recoger datos a finales de diciembre de 2026, durante la crisis, así que "habitual" quiere decir habitual para este período y no para un año tranquilo.',
  'Reroutes during VIP travel.': 'Cambios de ruta durante viajes VIP.',
  'The FAA gives "special operations" as the reason for reroutes of several kinds, and it uses the same words when it clears airspace for presidential travel. So while a VIP flight restriction is in force in Florida, reroutes for "special operations" are shown but do not make Airspace unusual. At Christmas 2026 nine such reroutes around Palm Beach, most of them for private jets, would otherwise have counted.':
    'La FAA da "operaciones especiales" como motivo de cambios de ruta de varios tipos, y usa las mismas palabras cuando despeja el espacio aéreo para un viaje presidencial. Por eso, mientras haya en vigor en la Florida una restricción de vuelo por un viaje VIP, los cambios de ruta por "operaciones especiales" se muestran pero no ponen Espacio aéreo en "Inusual". En la Navidad de 2026, nueve cambios de ruta de ese tipo alrededor de Palm Beach, la mayoría para jets privados, habrían contado de no ser por esta regla.',
  'Aircraft at their home base.': 'Aeronaves en su base.',
  'A tanker within 15 nautical miles of MacDill Air Force Base in Tampa, where the tankers live, is described as being at its home base and not as near Cuba. It still counts in the totals that are compared with a usual day, because the usual day was counted the same way.':
    'Un avión cisterna a menos de 15 millas náuticas de la Base de la Fuerza Aérea MacDill, en Tampa, donde tienen su base los cisternas, se describe como en su base y no como cerca de Cuba. Sigue contando en los totales que se comparan con un día habitual, porque el día habitual se contó de la misma manera.',
  'Whole percentages.': 'Porcentajes enteros.',
  'The page prints market odds as whole numbers from 10% up, and the rules read the exact figure. Where the two fall on different sides of a line, the Markets tile gives the exact figure.':
    'La página muestra las probabilidades de los mercados en números enteros a partir del 10%, y las reglas leen la cifra exacta. Cuando las dos caen en lados distintos de un umbral, la ficha Mercados da la cifra exacta.',
  'What "confirmed" means': 'Qué significa "confirmado"',
  'Headlines that tell the same story are grouped into one. A story is confirmed when three or more separate outlets outside Cuban state media carry it, or when it comes from an official source. Cuban state outlets repeating each other do not count as separate. Rumors and social posts never confirm anything.':
    'Los titulares que cuentan la misma historia se agrupan en una sola. Una historia está confirmada cuando la publican tres o más medios distintos que no sean medios estatales cubanos, o cuando viene de una fuente oficial. Los medios estatales cubanos que se repiten entre sí no cuentan como distintos. Los rumores y las publicaciones en redes sociales nunca confirman nada.',
  'Official sources.': 'Fuentes oficiales.',
  "Ministries publish everything they do. An item from an official site counts only when its headline has four or more words and names the United States, an attack, or a step in Cuba's defence.":
    'Los ministerios publican todo lo que hacen. Un elemento de un sitio oficial cuenta solo cuando su titular tiene cuatro o más palabras y menciona a Estados Unidos, un ataque o una medida de la defensa de Cuba.',
  'Two groupings.': 'Dos formas de agrupar.',
  'The rules group strictly: a headline joins a story when it shares two or more key words with it, making up at least 60% of the shorter headline. Outlets word the same event differently, so under that rule one warship sighting ran as five stories. For reading, the timeline, the marks on the chart and the lists of reports group more loosely: a headline also joins when it shares three or more key words, two of them not among the most common ones, and was published within 24 hours. The looser groups are for showing only. They cannot confirm anything and do not move the level. The timeline\'s default view shows events carried by two or more outlets, and "Everything" adds the rest.':
    'Las reglas agrupan de forma estricta: un titular se une a una historia cuando comparte con ella dos o más palabras clave, que sean al menos el 60% del titular más corto. Los medios redactan el mismo evento de maneras distintas, así que con esa regla el avistamiento de un solo buque de guerra salió como cinco historias. Para la lectura, la cronología, las marcas del gráfico y las listas de reportes agrupan de forma más flexible: un titular también se une cuando comparte tres o más palabras clave, dos de ellas fuera de las más comunes, y se publicó con menos de 24 horas de diferencia. Los grupos más flexibles son solo para mostrar. No pueden confirmar nada y no mueven el nivel. La vista inicial de la cronología muestra los eventos publicados por dos o más medios, y "Todo" añade el resto.',
  // The English page shows Spanish headlines in an AI translation. This page shows them as written, so it says that instead.
  'Headlines in Spanish are translated to English by AI, a batch at a time, so a new one can show in Spanish for up to half an hour. A translated headline is marked "translated", and tapping the mark shows the original.':
    'Para agruparlos y evaluarlos, los titulares en español se traducen al inglés con IA, por tandas. En esta versión en español, un titular escrito en español se muestra en su original, y uno escrito en inglés se muestra en inglés, como lo publicó su fuente, con la marca "en inglés".',
  'What the page cannot see': 'Lo que la página no puede ver',
  'Aircraft with transponders switched off, which is normal for military aircraft on a real operation.':
    'Las aeronaves con el transpondedor apagado, que es lo normal en las aeronaves militares durante una operación real.',
  'Ships, directly. There is no free feed of warship positions. The map draws a ship only where a post or report says it was, inside a circle that shows how approximate that is. A report that names no place is listed but not drawn.':
    'Los buques, de forma directa. No existe una fuente gratuita de posiciones de buques de guerra. El mapa dibuja un buque solo donde una publicación o un reporte dice que estaba, dentro de un círculo que muestra qué tan aproximada es esa posición. Un reporte que no nombra ningún lugar aparece en la lista pero no se dibuja.',
  'Submarines, missiles, cyber attacks and anything classified.': 'Los submarinos, los misiles, los ciberataques y todo lo que sea secreto.',
  'Anything the press has not reported yet. The news lags events by minutes to hours.':
    'Todo lo que la prensa todavía no ha reportado. Las noticias llegan entre minutos y horas después de los hechos.',
  'A quiet status is not a guarantee. It means these public signs are not showing.': 'Un nivel "En calma" no es una garantía. Quiere decir que estas señales públicas no se están viendo.',
  'Posts from X': 'Publicaciones de X',
  // As above: what this page does with posts in Spanish and in English.
  "The posts at the top of the watch are found by Grok, an AI model with search access to X, about once an hour while someone has the page open. It looks for the latest post on the subject from each of 15 large news accounts, from a set of officials and reporters, from two analysts the site follows closely (@agusantonetti and @BrianPFonseca), and for posts spreading widely in the past 10 hours. Posts in other languages are translated to English by the same model, with the original one click away. The page shows each post's view count, which is as the model reported it and can be off. A viral post is not a confirmed one: open it and judge the account.":
    'Las publicaciones que aparecen arriba en la página principal las encuentra Grok, un modelo de IA con acceso de búsqueda a X, más o menos una vez por hora mientras alguien tenga la página abierta. Busca la publicación más reciente sobre el tema de cada una de 15 grandes cuentas de noticias, de un grupo de autoridades y periodistas y de dos analistas que el sitio sigue de cerca (@agusantonetti y @BrianPFonseca), y las publicaciones que más se difundieron en las últimas 10 horas. En esta versión en español, las publicaciones escritas en español se muestran como se escribieron, y las escritas en inglés se muestran en inglés, con la marca "en inglés". Las de otros idiomas se muestran en la traducción al inglés que hace el mismo modelo, con el original a un clic. La página muestra la cantidad de vistas de cada publicación, que es la que reportó el modelo y puede no ser exacta. Una publicación viral no es una publicación confirmada: ábrela y juzga la cuenta.',
  'The page shows three news outlets that have posted. Fox News, The New York Times and CNN come first. If one of them has nothing, its place goes to whichever of the others posted most recently: Reuters, the Associated Press, BBC World, The Wall Street Journal, Bloomberg, NBC News, CBS News, ABC News, The Washington Post, the Miami Herald, Axios and Politico.':
    'La página muestra tres medios de noticias que hayan publicado. Fox News, The New York Times y CNN van primero. Si alguno no tiene nada, su lugar pasa al que haya publicado más recientemente entre los demás: Reuters, Associated Press, BBC World, The Wall Street Journal, Bloomberg, NBC News, CBS News, ABC News, The Washington Post, el Miami Herald, Axios y Politico.',
  'Where AI is used': 'Dónde se usa la IA',
  'Grok, an AI model, finds the posts from X, translates posts and headlines that are not in English, and reads ship reports. It plays no part in the level or the warning signs, which follow the fixed rules above. AI can misread or mistranslate: open the source before relying on a line.':
    'Grok, un modelo de IA, encuentra las publicaciones de X, traduce al inglés las publicaciones y los titulares que no están en inglés, y lee los reportes sobre buques. No interviene en el nivel ni en las señales de alerta, que siguen las reglas fijas de arriba. La IA puede leer mal o traducir mal: abre la fuente antes de fiarte de una línea.',
  'Readings behind the warning signs': 'Lecturas detrás de las señales de alerta',
  'Readings that changed before earlier US operations, each taken straight from its source. They feed the warning signs as the table above says.':
    'Lecturas que cambiaron antes de operaciones anteriores de Estados Unidos, cada una tomada directamente de su fuente. Alimentan las señales de alerta como dice la tabla de arriba.',
  'US airline flights to Cuba.': 'Vuelos de aerolíneas de Estados Unidos a Cuba.',
  "An attack is unlikely while American airliners and their crews are on the ground in Cuba, so a day when they stop coming is worth noticing. American Airlines flies Miami to Havana about six times a day and Delta once. No free source gives airline routes, so the collector recognises a flight by its path, under two rules. First, an aircraft with a US airline callsign seen below 24,000 ft within 75 nautical miles of a Cuban airport is landing there or leaving. Second, receivers lose Havana flights about 80 nautical miles north of the city while they are still at 18,000 to 28,000 ft, so a flight that stays at or below 28,500 ft, comes within 115 nautical miles of Havana and is never seen further south counts as a Havana flight. Flights that only cross Cuba fly higher and are seen further south. The rules were checked against the adsb.lol archive of full aircraft tracks, where they found the daily flights and their returns, and the days before this site began counting were read from that archive. A day's count can be off by one or two.":
    'Un ataque es poco probable mientras haya aviones comerciales estadounidenses y sus tripulaciones en tierra en Cuba, así que vale la pena notar un día en que dejen de llegar. American Airlines vuela de Miami a La Habana unas seis veces al día, y Delta una. Ninguna fuente gratuita da las rutas de las aerolíneas, así que el recolector reconoce un vuelo por su trayectoria, con dos reglas. Primera: una aeronave con indicativo de una aerolínea de Estados Unidos vista por debajo de 24,000 pies a menos de 75 millas náuticas de un aeropuerto cubano está aterrizando allí o saliendo. Segunda: los receptores pierden los vuelos de La Habana a unas 80 millas náuticas al norte de la ciudad, cuando todavía están entre 18,000 y 28,000 pies, así que un vuelo que se mantiene en 28,500 pies o menos, se acerca a menos de 115 millas náuticas de La Habana y nunca se ve más al sur cuenta como un vuelo de La Habana. Los vuelos que solo cruzan Cuba van más alto y se ven más al sur. Las reglas se comprobaron con el archivo de trayectorias completas de aeronaves de adsb.lol, donde encontraron los vuelos diarios y sus regresos, y los días anteriores a que este sitio empezara a contar se leyeron de ese archivo. El conteo de un día puede fallar por uno o dos.',
  "The page also says how many US airliners are in Cuba: nothing is seen on the ground itself, so an aircraft counts from when it passes out of view heading in until the same aircraft is seen again, coming back out or on its way to Miami, for up to three and a half hours. Each flight goes out of view about 80 nautical miles north of Havana, about 20 minutes before landing, and the same aircraft comes back into view about two hours later under its return number. The times in the week's grid are when it passed out of view. A timetable is learned from the past week: a flight number seen heading to Havana on most days, with its usual time. A regular flight that is 90 minutes late counts as missing, and two missing in a day make Airspace unusual. Once three full days are known, 24 hours with no US airline flight seen heading in, where two or more a day is usual, does the same.":
    'La página también dice cuántos aviones comerciales de Estados Unidos hay en Cuba: en tierra no se ve nada directamente, así que un avión cuenta desde que sale de la vista rumbo a Cuba hasta que se vuelve a ver al mismo avión, saliendo de regreso o camino a Miami, por un máximo de tres horas y media. Cada vuelo sale de la vista a unas 80 millas náuticas al norte de La Habana, unos 20 minutos antes de aterrizar, y el mismo avión vuelve a verse unas dos horas después con su número de vuelo de regreso. Las horas de la cuadrícula de la semana son las de cuando salió de la vista. Se aprende un horario de la última semana: un número de vuelo visto rumbo a La Habana la mayoría de los días, con su hora habitual. Un vuelo regular con 90 minutos de retraso cuenta como faltante, y dos faltantes en un día ponen Espacio aéreo en "Inusual". Cuando ya se conocen tres días completos, 24 horas sin ver ningún vuelo de aerolíneas de Estados Unidos rumbo a Cuba, cuando lo habitual son dos o más al día, hacen lo mismo.',
  "The flights section shows three figures, and each is worded for the hour. A zero at night says it is normal overnight. On a day the site did not count from the start, it shows the day before. The strip of flights in the air is drawn only while one is in the air or in Cuba, and the board of today's flights only once one has been seen or has gone missing. Flights are named by airline, so the callsign AAL2699 reads American 2699.":
    'La sección de vuelos muestra tres cifras, y cada una se redacta según la hora. Un cero de noche dice que es normal de noche. En un día que el sitio no contó desde el principio, muestra el día anterior. La franja de vuelos en el aire se dibuja solo mientras hay uno en el aire o en Cuba, y el tablero de los vuelos de hoy solo cuando ya se vio alguno o falta alguno. Los vuelos se nombran por aerolínea, así que el indicativo AAL2699 se lee American 2699.',
  'Airspace notices.': 'Avisos de espacio aéreo.',
  'Three lists from the FAA. First, traffic advisories from its command centre that touch Miami, San Juan or the oceanic routes: each is opened and read for the reason it states. The page gives those for "special operations" in one sentence, naming the airports, with a link to the FAA\'s list. Second, temporary flight restrictions in Florida and Puerto Rico. Most are standing ones, such as the restriction over a theme park, so the page lists only those that began in the past seven days. A VIP restriction of any age sets aside the reroutes, as described above. Third, the FAA\'s security notices to airlines by country.':
    'Tres listas de la FAA. Primera: los avisos de tráfico de su centro de mando que tocan Miami, San Juan o las rutas oceánicas. Cada uno se abre y se lee para ver el motivo que declara. La página resume en una oración los que son por "operaciones especiales", nombrando los aeropuertos, con un enlace a la lista de la FAA, que está en inglés. Segunda: las restricciones temporales de vuelo en la Florida y Puerto Rico. La mayoría son permanentes, como la restricción sobre un parque temático, así que la página lista solo las que empezaron en los últimos siete días. Una restricción por un viaje VIP, de cualquier antigüedad, deja sin contar los cambios de ruta, como se explica arriba. Tercera: los avisos de seguridad de la FAA a las aerolíneas, por país.',
  'Tankers and transports.': 'Cisternas y transportes.',
  "Every 5 minutes the collector notes which military tankers, transports and surveillance aircraft are in the air with transponders on, between Florida and the southern Caribbean. A day's figure is the number of different aircraft seen that day, in Havana time. Counting began on 26 December 2026. Until there are seven full days the count reads Too new to judge unless it reaches the fixed surge line of 10 tankers, and its chart appears once there are three days to draw. Aircraft with transponders off are not seen, and on the night of an operation most would be off.":
    'Cada 5 minutos el recolector anota qué aviones militares cisterna, de transporte y de vigilancia están en el aire con el transpondedor encendido, entre la Florida y el sur del Caribe. La cifra de un día es la cantidad de aeronaves distintas vistas ese día, en hora de La Habana. El conteo empezó el 26 de diciembre de 2026. Hasta que haya siete días completos, el conteo marca "Muy reciente para juzgar", salvo que llegue al umbral fijo de repunte de 10 cisternas, y su gráfico aparece cuando hay tres días que dibujar. Las aeronaves con el transpondedor apagado no se ven, y en la noche de una operación la mayoría lo tendría apagado.',
  'Travel advice.': 'Consejos de viaje.',
  'The advice for Cuba from the United States, the United Kingdom, Canada and Germany, put on one four-step scale. Advice also changes for hurricanes, shortages and blackouts, so read the reason at the source.':
    'Los consejos para Cuba de Estados Unidos, el Reino Unido, Canadá y Alemania, puestos en una misma escala de cuatro escalones. Los consejos también cambian por huracanes, escasez y apagones, así que lee el motivo en la fuente.',
  'Navy ships.': 'Buques de la Marina.',
  'The weekly Fleet and Marine Tracker of USNI News (US Naval Institute). The page keeps its ship names, hull numbers and counts, and links to it for the rest. The ships it names are listed beside the map together with ships reported in posts, each with its kind in words in place of its hull number, and they are not drawn on the map because the tracker gives a region and no position. It lists mainly carrier and amphibious groups and no submarines, and it is up to a week old. An operation against Cuba would not need a carrier, so a low count here is weak reassurance.':
    'El informe semanal Fleet and Marine Tracker de USNI News (Instituto Naval de Estados Unidos). La página guarda los nombres de los buques, sus números de casco y los conteos, y enlaza al informe para lo demás. Los buques que nombra aparecen en la lista junto al mapa, con los buques reportados en publicaciones, cada uno con su tipo en palabras en lugar de su número de casco, y no se dibujan en el mapa porque el informe da una región y no una posición. Recoge sobre todo grupos de portaaviones y anfibios, y ningún submarino, y puede tener hasta una semana de antigüedad. Una operación contra Cuba no necesitaría un portaaviones, así que un conteo bajo aquí tranquiliza poco.',
  'Ships with no name.': 'Buques sin nombre.',
  'A post that describes "a US Navy warship" without naming it cannot be told apart from a ship already listed. While a named ship is reported, such posts get no row of their own and are listed under the named ship with the most reports.':
    'Una publicación que describe "un buque de guerra de la Marina de Estados Unidos" sin nombrarlo no se puede distinguir de un buque que ya está en la lista. Mientras se reporte un buque con nombre, esas publicaciones no tienen fila propia y aparecen bajo el buque con nombre que tenga más reportes.',
  'Prices are from Polymarket, where people bet real money on yes or no questions. A price of 18 cents for yes reads as an 18% chance. Thin markets swing on rumor, and a bet is not knowledge.':
    'Los precios son de Polymarket, donde la gente apuesta dinero real a preguntas de sí o no. Un precio de 18 centavos por el sí se lee como una probabilidad del 18%. Los mercados con poco volumen se mueven con rumores, y una apuesta no es conocimiento. Las preguntas y las reglas de cada mercado se muestran en inglés, como las publica Polymarket.',
  'Sharp moves.': 'Movimientos bruscos.',
  'Prices are read in 10-minute steps. Each price is first replaced by the middle value of itself and its two neighbours on each side, which removes one-off spikes from single odd trades. A move of 4 points or more within one hour is then listed in the timeline as a market move. Markets with less than $50,000 traded in the past day are left out, because a single small bet can move them. Moves that fall back within 40 minutes are left out.':
    'Los precios se leen en pasos de 10 minutos. Cada precio se reemplaza primero por el valor central entre él y sus dos vecinos de cada lado, lo que elimina los picos aislados de operaciones raras. Un movimiento de 4 puntos o más dentro de una hora aparece entonces en la cronología como un movimiento del mercado. Los mercados con menos de $50,000 negociados en el último día se dejan fuera, porque una sola apuesta pequeña puede moverlos. Los movimientos que se revierten en menos de 40 minutos se dejan fuera.',
  'Marks on the chart.': 'Marcas en el gráfico.',
  'The numbered marks are up to three of the most widely carried events from the timeline, placed at the time each was first reported. The headline of the newest shows under the chart, and tapping a number shows that event. They show what happened around a price move. They do not prove the event caused it.':
    'Las marcas numeradas son hasta tres de los eventos de la cronología publicados por más medios, puestos en la hora en que cada uno se reportó por primera vez. El titular del más reciente aparece debajo del gráfico, y al tocar un número se muestra ese evento. Muestran qué pasó alrededor de un movimiento del precio. No prueban que el evento lo haya causado.',
  'Largest bets.': 'Apuestas más grandes.',
  'The collector reads recent trades on the three charted markets every 5 minutes and keeps single trades of $1,000 or more for a day. The page shows the three largest. Buying shares of No is shown as a bet against, buying Yes as a bet on, and selling as cashing out of that bet. Trades made while the collector was not running can be missed. Traders are not named.':
    'El recolector lee cada 5 minutos las operaciones recientes en los tres mercados de los gráficos y guarda durante un día las operaciones individuales de $1,000 o más. La página muestra las tres más grandes. Comprar acciones de No se muestra como una apuesta en contra, comprar Sí como una apuesta a favor, y vender como el retiro de esa apuesta. Las operaciones hechas mientras el recolector no estaba funcionando pueden faltar. No se nombra a quienes operan.',
  'The main strike market is charted near the top of the page. The other two charted markets, the odds by deadline and the largest bets are under "More markets" further down. Sums are rounded, so $1,022,683 reads $1.0M.':
    'El mercado principal sobre un ataque tiene su gráfico cerca del inicio de la página. Los otros dos mercados con gráfico, las probabilidades por fecha límite y las apuestas más grandes están más abajo, en "Más mercados". Las sumas se redondean, así que $1,022,683 se lee $1.0 millón.',
  'Sites on the map': 'Sitios en el mapa',
  "The fixed sites are places that public reporting names when it discusses Cuba's military and its weak points: bases, airfields, ports, listening stations, and fuel and power sites. Airfield positions are from OurAirports, power plant positions from the Global Power Plant Database of the World Resources Institute. The four listening sites are those described by CSIS (Center for Strategic and International Studies), a Washington research institute, from satellite images. Three of them are placed from press descriptions and can be several km off. No reliable public source gives the positions of Cuba's air defence radars or missile batteries, so none are drawn. A marked site is not a prediction that it would be struck.":
    'Los sitios fijos son lugares que los reportes públicos nombran cuando hablan de las fuerzas armadas de Cuba y de sus puntos débiles: bases, aeródromos, puertos, estaciones de escucha y sitios de combustible y electricidad. Las posiciones de los aeródromos son de OurAirports, y las de las centrales eléctricas, de la Global Power Plant Database (base de datos mundial de centrales eléctricas) del World Resources Institute. Los cuatro sitios de escucha son los que describió el CSIS (Center for Strategic and International Studies, Centro de Estudios Estratégicos e Internacionales), un instituto de investigación de Washington, a partir de imágenes de satélite. Tres de ellos están situados según descripciones de la prensa y pueden estar a varios km de su lugar real. Ninguna fuente pública confiable da la posición de los radares de defensa aérea ni de las baterías de misiles de Cuba, así que no se dibuja ninguno. Que un sitio esté marcado no es una predicción de que sería atacado.',
  'Ship photos.': 'Fotos de buques.',
  'A ship has a photograph only when the report names it and Wikipedia has an article about that ship, in service now. Any other ship is shown as an outline of its class.':
    'Un buque tiene fotografía solo cuando el reporte lo nombra y Wikipedia tiene un artículo sobre ese buque, en servicio actualmente. Cualquier otro buque se muestra como una silueta de su clase.',
  'Loading source status…': 'Cargando el estado de las fuentes…',
  Kind: 'Tipo',
  Items: 'Cant.',
  Problem: 'Problema',
  'Airspace notices: FAA (fly.faa.gov, tfr.faa.gov, faa.gov). Travel advice: gov.uk, travel.gc.ca, auswaertiges-amt.de and travel.state.gov. Navy ships: USNI News.':
    'Avisos de espacio aéreo: FAA (fly.faa.gov, tfr.faa.gov, faa.gov). Consejos de viaje: gov.uk, travel.gc.ca, auswaertiges-amt.de y travel.state.gov. Buques de la Marina: USNI News.',
  'Aircraft: adsb.fi, with adsb.lol as backup. Internet connectivity: IODA (Internet Outage Detection and Analysis) at Georgia Tech. Market odds: Polymarket. Posts from X: found by Grok search, only while someone has the page open. Coastlines: Natural Earth.':
    'Aeronaves: adsb.fi, con adsb.lol como respaldo. Conectividad a internet: IODA (Internet Outage Detection and Analysis, detección y análisis de cortes de internet), de Georgia Tech. Probabilidades en los mercados: Polymarket. Publicaciones de X: encontradas con la búsqueda de Grok, solo mientras alguien tiene la página abierta. Costas: Natural Earth.',
  'Accounts and other monitors': 'Cuentas y otros monitores',
  'Accounts worth following directly. Each opens on X.': 'Cuentas que vale la pena seguir directamente. Cada una se abre en X.',

  // ---------- levels and warning signs (watch.js) ----------
  Quiet: 'En calma',
  'No warning sign at alarm level and fewer than three unusual.': 'Ninguna señal de alerta en nivel de alarma y menos de tres inusuales.',
  Elevated: 'Elevado',
  'One warning sign at alarm level, or three or more unusual.': 'Una señal de alerta en nivel de alarma, o tres o más inusuales.',
  'Signs of imminent action': 'Señales de acción inminente',
  'Two or more warning signs at alarm level.': 'Dos o más señales de alerta en nivel de alarma.',
  'Attack reported under way': 'Se reporta un ataque en curso',
  'Three or more separate outlets, or an official source, report strikes, bombing or a landing in progress.':
    'Tres o más medios distintos, o una fuente oficial, reportan ataques, bombardeos o un desembarco en curso.',
  warship: 'buque de guerra',
  Military: 'Militar',
  Official: 'Oficial',
  Diplomacy: 'Diplomacia',
  unknown: 'sin datos',
  'Too new to judge': 'Muy reciente para juzgar',
  'MacDill Air Force Base': 'Base de la Fuerza Aérea MacDill',
  'US military posture': 'Postura militar de EE. UU.',
  'Outlets reported warship movement in the past day.': 'Los medios reportaron movimiento de buques de guerra en el último día.',
  'US warship movement reported': 'Se reporta movimiento de buques de guerra de EE. UU.',
  'No aircraft data right now': 'Sin datos de aeronaves por ahora',
  'No aircraft data right now.': 'No hay datos de aeronaves en este momento.',
  'As usual': 'Lo habitual',
  'No US forces seen near Cuba': 'No se ven fuerzas de EE. UU. cerca de Cuba',
  missing: 'falta',
  'Airspace closure reported': 'Se reporta un cierre del espacio aéreo',
  'Outlets report a closure of airspace or a halt to flights.': 'Los medios reportan un cierre del espacio aéreo o una suspensión de vuelos.',
  'US notice prohibits flights over Cuba': 'Un aviso de EE. UU. prohíbe los vuelos sobre Cuba',
  'A US security notice to airlines prohibits flights in Cuban airspace.': 'Un aviso de seguridad de Estados Unidos a las aerolíneas prohíbe los vuelos en el espacio aéreo cubano.',
  'A US security notice names Cuba': 'Un aviso de seguridad de Estados Unidos menciona a Cuba',
  'No US airline flight into Cuba for 24 hours': 'Ningún vuelo de aerolíneas de EE. UU. hacia Cuba en 24 horas',
  'Flight changes reported': 'Se reportan cambios en los vuelos',
  'Nothing unusual in the air': 'Nada inusual en el aire',
  'That is the kind of restriction set up when the president travels.': 'Es el tipo de restricción que se establece cuando viaja el presidente.',
  'Traffic thinning out is an early sign that airlines are avoiding the area.': 'Que el tráfico disminuya es una señal temprana de que las aerolíneas evitan la zona.',
  'No US security notice to airlines names Cuba.': 'Ningún aviso de seguridad de Estados Unidos a las aerolíneas menciona a Cuba.',
  'Official words': 'Declaraciones oficiales',
  'Order or call to leave Cuba reported': 'Se reporta una orden o un llamado a salir de Cuba',
  'US travel advice: do not travel': 'Alerta de viaje de EE. UU.: no viajar',
  'The US travel advisory for Cuba is at level 4 of 4, "do not travel".': 'La alerta de viaje de Estados Unidos para Cuba está en el nivel 4 de 4, "no viajar".',
  'US embassy departure ordered': 'Se ordena la salida de la embajada de EE. UU.',
  'The US travel advisory says the departure of embassy staff is ordered.': 'La alerta de viaje de Estados Unidos dice que se ordena la salida del personal de la embajada.',
  'US embassy departure authorized': 'Se autoriza la salida de la embajada de EE. UU.',
  'The US travel advisory says the departure of embassy staff is authorized.': 'La alerta de viaje de Estados Unidos dice que se autoriza la salida del personal de la embajada.',
  'US travel advice at level 3 of 4': 'Alerta de viaje de EE. UU. en nivel 3 de 4',
  'The US travel advisory for Cuba is at level 3 of 4, "reconsider travel".': 'La alerta de viaje de Estados Unidos para Cuba está en el nivel 3 de 4, "reconsiderar el viaje".',
  'New statement from an official source': 'Nueva declaración de una fuente oficial',
  'No new official statement': 'Sin declaraciones oficiales nuevas',
  'No new official statement in the past day.': 'No hay declaraciones oficiales nuevas en el último día.',
  'US travel advisory level not read.': 'No se pudo leer el nivel de la alerta de viaje de Estados Unidos.',
  'Embassy closing or break in relations reported': 'Se reporta el cierre de una embajada o una ruptura de relaciones',
  'Diplomatic move reported': 'Se reporta un movimiento diplomático',
  'No government says leave': 'Ningún gobierno dice que hay que salir',
  'No diplomatic move reported': 'No se reporta ningún movimiento diplomático',
  'No confirmed diplomatic move in the past two days.': 'Ningún movimiento diplomático confirmado en los últimos dos días.',
  'Internet connectivity not read.': 'No se pudo leer la conectividad a internet.',
  'Mobilisation or martial law reported': 'Se reporta movilización o ley marcial',
  'Nationwide blackout reported': 'Se reporta un apagón nacional',
  'Alert measures reported in Cuba': 'Se reportan medidas de alerta en Cuba',
  'Internet reading not available': 'Lectura de internet no disponible',
  'A sudden nationwide loss of internet or power can come before or with an attack, or with a crackdown. Cuba also has frequent ordinary blackouts.':
    'Una caída repentina de internet o de la electricidad en todo el país puede llegar antes de un ataque o junto con él, o con una ola de represión. En Cuba también son frecuentes los apagones comunes.',
  'Market odds': 'Probabilidades en los mercados',
  'No open market on a strike found': 'No se encontró ningún mercado abierto sobre un ataque',
  'No open market on a strike found.': 'No se encontró ningún mercado abierto sobre un ataque.',
  'All six warning signs read as usual.': 'Las seis señales de alerta marcan lo habitual.',

  // ---------- the watch page (app.js) ----------
  'No reading': 'Sin lectura',
  'Two or more outlets': 'Dos o más medios',
  Everything: 'Todo',
  Reported: 'Reportado',
  'None of the six warning signs is unusual.': 'Ninguna de las seis señales de alerta es inusual.',
  'All warning signs': 'Todas las señales de alerta',
  'how the level is set': 'cómo se fija el nivel',
  'No headlines have been collected yet, so the level rests on aircraft, connectivity and market data alone.':
    'Todavía no se han recogido titulares, así que el nivel se basa solo en datos de aeronaves, de conectividad y de los mercados.',
  'Open this post on X': 'Abrir esta publicación en X',
  'needs the relay with a Grok key.': 'necesita el servidor intermedio con una clave de Grok.',
  ' The search budget is used up, so these will not refresh.': ' El presupuesto de búsqueda se agotó, así que estas publicaciones no se actualizarán.',
  " Today's refresh limit is reached.": ' Se alcanzó el límite de actualizaciones de hoy.',
  ' The last refresh failed, so these are older.': ' La última actualización falló, así que estas publicaciones son más antiguas.',
  'no posts fetched yet.': 'todavía no se han buscado publicaciones.',
  'Posts are off.': 'Las publicaciones están desactivadas.',
  'No post on this from the large news outlets in the past 24 hours.': 'Ninguna publicación sobre esto de los grandes medios de noticias en las últimas 24 horas.',
  'Top analysts': 'Analistas destacados',
  'Government accounts': 'Cuentas de gobierno',
  'Reported US strike': 'Ataque de EE. UU. reportado',
  'US strikes reported': 'Ataques de EE. UU. reportados',
  'strike reported': 'ataque reportado',
  'Place not given': 'Lugar no indicado',
  'outlets': 'medios',
  'outlet': 'medio',
  'Drawn at the town named, not the exact spot.': 'Dibujado en la localidad nombrada, no en el punto exacto.',
  'From government accounts, or two or more outlets naming the same town. Drawn at the town named, not the exact spot.': 'Según cuentas de gobierno, o dos o más medios que nombran la misma localidad. Dibujado en la localidad nombrada, no en el punto exacto.',
  'Aircraft carrier': 'Portaaviones',
  'Amphibious assault ship': 'Buque de asalto anfibio',
  'Amphibious transport ship': 'Buque de transporte anfibio',
  'Dock landing ship': 'Buque de desembarco con dique',
  'Expeditionary sea base': 'Base marítima expedicionaria',
  Destroyer: 'Destructor',
  Cruiser: 'Crucero',
  'Littoral combat ship': 'Buque de combate litoral',
  Submarine: 'Submarino',
  'Hospital ship': 'Buque hospital',
  'Fleet oiler': 'Buque petrolero de la flota',
  'Supply ship': 'Buque de suministro',
  'Coast Guard cutter': 'Patrullero de la Guardia Costera',
  'Navy ship': 'Buque de la Marina',
  seen: 'visto',
  source: 'fuente',
  'source not linked': 'fuente sin enlace',
  'type not identified': 'tipo no identificado',
  'launch cells': 'celdas de lanzamiento',
  'The report does not say what kind of ship this is.': 'El reporte no dice qué tipo de buque es.',
  'Weapons: ': 'Armas: ',
  'No report names a place, so it is listed in the corner of the map and not drawn at a spot.': 'Ningún reporte nombra un lugar, así que aparece en la esquina del mapa y no se dibuja en un punto.',
  'Named in the weekly Fleet and Marine Tracker of USNI News (US Naval Institute), which gives a region and no position, so it is not drawn on the map. ':
    'Lo nombra el informe semanal Fleet and Marine Tracker de USNI News (Instituto Naval de Estados Unidos), que da una región y no una posición, así que no se dibuja en el mapa. ',
  none: 'ninguno',
  'Ship reports are off.': 'Los reportes de buques están desactivados.',
  'No ship position reported in the past 48 hours.': 'No se reportó la posición de ningún buque en las últimas 48 horas.',
  'Outline only: the report does not say what kind of ship this is.': 'Solo silueta: el reporte no dice qué tipo de buque es.',
  'Type not broadcast': 'Tipo no transmitido',
  missiles: 'misiles',
  'No description for this type yet.': 'Todavía no hay descripción para este tipo.',
  'No military aircraft visible between Florida and Jamaica right now.': 'No se ve ninguna aeronave militar entre la Florida y Jamaica en este momento.',
  '24 hours': '24 horas',
  '7 days': '7 días',
  '30 days': '30 días',
  All: 'Todo',
  'What counts as yes': 'Qué cuenta como sí',
  now: 'ahora',
  'no figure for the past day': 'sin cifra del último día',
  'flat over the past day': 'sin cambio en el último día',
  'No price history for this range.': 'No hay historial de precios para este período.',
  'bet against': 'apuesta en contra',
  'bet on': 'apuesta a favor',
  'cashed out of a bet against': 'retiro de una apuesta en contra',
  'cashed out of a bet on': 'retiro de una apuesta a favor',
  'Odds by deadline': 'Probabilidades por fecha límite',
  'Largest bets': 'Apuestas más grandes',
  'No single bet of $1,000 or more seen in the past day.': 'No se vio ninguna apuesta individual de $1,000 o más en el último día.',
  'The biggest single bets of the past day. Big money is not inside knowledge.': 'Las mayores apuestas individuales del último día. Mucho dinero no es información privilegiada.',
  'VIP travel': 'Viaje VIP',
  Security: 'Seguridad',
  Special: 'Especial',
  Hazard: 'Peligro',
  'Drone ban at an event': 'Prohibición de drones en un evento',
  Tankers: 'Cisternas',
  Transports: 'Transportes',
  Surveillance: 'Vigilancia',
  'No warning': 'Sin advertencia',
  'Take care': 'Tener precaución',
  'Avoid non-essential travel': 'Evitar los viajes no esenciales',
  'Avoid all travel': 'Evitar todo viaje',
  'Reports behind this reading': 'Reportes detrás de esta lectura',
  'official source': 'fuente oficial',
  'Tankers and transports ': 'Cisternas y transportes ',
  'Counting has just started.': 'El conteo acaba de empezar.',
  'Military tankers, transports and surveillance aircraft seen per day': 'Aviones militares cisterna, de transporte y de vigilancia vistos por día',
  'Navy ships': 'Buques de la Marina',
  'The latest weekly Navy tracker names no ship in nearby waters. ': 'El último informe semanal de la flota no nombra ningún buque en aguas cercanas. ',
  'It is listed beside the map.': 'Está en la lista junto al mapa.',
  'They are listed beside the map.': 'Están en la lista junto al mapa.',
  'Ships named nearby, week by week:': 'Buques nombrados cerca, semana a semana:',
  ', from USNI News (US Naval Institute). It lists mainly carrier and amphibious groups and no submarines.':
    ', de USNI News (Instituto Naval de Estados Unidos). Recoge sobre todo grupos de portaaviones y anfibios, y ningún submarino.',
  'Ships named in nearby waters, by week': 'Buques nombrados en aguas cercanas, por semana',
  'Key West': 'Cayo Hueso',
  ' Most are for private aircraft.': ' La mayoría son para aeronaves privadas.',
  ' The FAA does not say what the "special operations" are. ': ' La FAA no dice qué son las "operaciones especiales". ',
  'The list at the FAA': 'La lista en la FAA',
  'Route advisories could not be read.': 'No se pudieron leer los avisos de rutas.',
  'Flight reroutes': 'Cambios de ruta de vuelo',
  'Flight restrictions new this week': 'Restricciones de vuelo nuevas esta semana',
  'US security notices to airlines that name Cuba': 'Avisos de seguridad de Estados Unidos a las aerolíneas que mencionan a Cuba',
  'Latest from officials': 'Lo último de las autoridades',
  ' on X': ' en X',
  'United States': 'Estados Unidos',
  'United Kingdom': 'Reino Unido',
  'A government that tells its citizens to leave, or pulls embassy staff out, often acts on warnings the public has not seen.':
    'Un gobierno que les dice a sus ciudadanos que salgan, o que retira al personal de su embajada, a menudo actúa por advertencias que el público no ha visto.',
  'Network routes to Cuba visible worldwide over 7 days, as a share of the usual level. Source: IODA (Internet Outage Detection and Analysis).':
    'Rutas de red hacia Cuba visibles en todo el mundo durante 7 días, como proporción del nivel habitual. Fuente: IODA (Internet Outage Detection and Analysis, detección y análisis de cortes de internet).',
  'Internet connectivity in Cuba over 7 days': 'Conectividad a internet en Cuba durante 7 días',
  'The chart is near the top of the page.': 'El gráfico está cerca del inicio de la página.',
  'US airliners': 'Aviones comerciales de EE. UU.',
  'Not read yet': 'Aún sin leer',
  'Waiting for flight data.': 'Esperando datos de vuelos.',
  'No regular flight due yet': 'Todavía no toca ningún vuelo regular',
  'An attack is unlikely while American airliners and their crews are in Cuba. Two regular flights missing in one day, or none seen for 24 hours, makes Airspace unusual.':
    'Un ataque es poco probable mientras haya aviones comerciales estadounidenses y sus tripulaciones en Cuba. Dos vuelos regulares faltantes en un día, o ninguno visto en 24 horas, ponen Espacio aéreo en "Inusual".',
  'The week of flights is further down the page.': 'La semana de vuelos está más abajo en la página.',
  'Flights between Miami and Havana now': 'Vuelos entre Miami y La Habana ahora',
  'out of view': 'fuera de la vista',
  "Today's regular flights to Havana": 'Vuelos regulares de hoy a La Habana',
  Today: 'Hoy',
  'not seen': 'no visto',
  'still due': 'pendiente',
  'US airliners in Cuba right now.': 'aviones comerciales de EE. UU. en Cuba en este momento.',
  "of today's regular flights seen so far": 'de los vuelos regulares de hoy vistos hasta ahora',
  "regular flights flew yesterday. Counting began after today's flights.": 'vuelos regulares volaron ayer. El conteo empezó después de los vuelos de hoy.',
  'regular flights flew yesterday. Today is not counted yet.': 'vuelos regulares volaron ayer. Hoy todavía no se cuenta.',
  'regular flights flew yesterday.': 'vuelos regulares volaron ayer.',
  'no regular flight counted yet': 'todavía no se ha contado ningún vuelo regular',
  'no timetable yet': 'todavía no hay horario',
  'Tap a dot for the time the flight dropped off tracking, about 20 minutes before landing. ':
    'Toca un punto para ver la hora en que el vuelo salió del seguimiento, unos 20 minutos antes de aterrizar. ',
  'How this works': 'Cómo funciona',
  'not watched': 'sin vigilar',
  'In the air now': 'En el aire ahora',
  'Top lane flies to Havana, bottom lane back to Miami. Aircraft parked at the right are counted as on the ground.':
    'El carril de arriba va a La Habana y el de abajo vuelve a Miami. Los aviones estacionados a la derecha se cuentan como en tierra.',
  'usual time out of view': 'hora habitual fuera de la vista',
  'seen today': 'visto hoy',
  'The past week': 'La última semana',
  'Show detail': 'Ver detalle',
  'Market move': 'Movimiento del mercado',
  ' on Polymarket': ' en Polymarket',
  'Cuban state media only': 'Solo medios estatales cubanos',
  'Waiting for headlines.': 'Esperando titulares.',
  'No report in the past two days bears on the question.': 'Ningún reporte de los últimos dos días tiene que ver con la pregunta.',
  'No event in the past two days was carried by two or more outlets. "Everything" shows single-outlet items.':
    'Ningún evento de los últimos dos días fue publicado por dos o más medios. "Todo" muestra los de un solo medio.',
  Unavailable: 'No disponible',
  'The page hit an error reading its data. Reload to try again.': 'La página tuvo un error al leer sus datos. Recárgala para intentarlo de nuevo.',
  'no posts right now: the relay did not answer.': 'no hay publicaciones por ahora: el servidor intermedio no respondió.',
  ' Position approximate.': ' Posición aproximada.',

  // ---------- the map (planes.js) ----------
  'Guantánamo Bay': 'Bahía de Guantánamo',
  Nassau: 'Nasáu',
  'Grand Cayman': 'Gran Caimán',
  'Great Inagua': 'Gran Inagua',
  'Port-au-Prince': 'Puerto Príncipe',
  'hijack code': 'código de secuestro',
  'radio failure code': 'código de falla de radio',
  'general emergency code': 'código de emergencia general',
  ground: 'tierra',
  'the relay (adsb.fi data)': 'el servidor intermedio (datos de adsb.fi)',
  'Coastlines: Natural Earth': 'Costas: Natural Earth',
  'Zoom in': 'Acercar',
  'Zoom out': 'Alejar',
  ' Base map failed to load.': ' No se pudo cargar el mapa base.',
  '100 nautical miles (nm)': '100 millas náuticas (mn)',
  'type unknown': 'tipo desconocido',
  'on ground': 'en tierra',
  'altitude unknown': 'altitud desconocida',
  'no callsign': 'sin indicativo',
  'over Cuba': 'sobre Cuba',
  'Aircraft are live. Ships are placed from news reports, so positions are rough.':
    'Las aeronaves se ven en vivo. Los buques se sitúan según reportes de prensa, así que sus posiciones son aproximadas.',
  'No aircraft snapshot yet. It appears after the first collector run.': 'Todavía no hay captura de aeronaves. Aparece después de la primera ejecución del recolector.',
  'No aircraft are reporting a position in the watch area right now.': 'Ninguna aeronave reporta su posición en la zona vigilada en este momento.',
  'Close aircraft details': 'Cerrar los detalles de la aeronave',
  'No callsign': 'Sin indicativo',
  Registration: 'Matrícula',
  Altitude: 'Altitud',
  'on the ground': 'en tierra',
  'Ground speed': 'Velocidad respecto al suelo',
  Heading: 'Rumbo',
  Squawk: 'Código transpondedor',
  ', over Cuba or within 12 nautical miles of its coast': ', sobre Cuba o a menos de 12 millas náuticas de su costa',
  'Hex code': 'Código hex',
  'Full track: ': 'Trayectoria completa: ',
  'blocked or offline': 'bloqueado o sin conexión',
  'Off Cuba, place not given: ': 'Frente a Cuba, sin lugar indicado: ',

  // ---------- charts (chart.js) ----------
  'No data yet.': 'Todavía no hay datos.',
  aircraft: 'aeronaves',
  'not counted': 'sin contar',

  // ---------- shared helpers (util.js) ----------
  'just now': 'ahora mismo',
  'n/a': 'n/d',

  // ---------- the method page (method.js) ----------
  'Independent press': 'Prensa independiente',
  'Cuban state media': 'Medios estatales cubanos',
  'World press': 'Prensa internacional',
  Unverified: 'Sin verificar',
  Signal: 'Señal',
  OK: 'Bien',
  Waiting: 'En espera',
  Failed: 'Falló',
  'Source status is not available yet.': 'El estado de las fuentes todavía no está disponible.',

  // ---------- fixed sites (sites.js) ----------
  'airfield position from OurAirports': 'la del aeródromo, según OurAirports',
  'plant position from the Global Power Plant Database': 'la de la central, según la Global Power Plant Database',
  'placed at the town it is reported in, so it may be a few km off': 'situada en el pueblo donde se reporta; puede estar a unos km',
  'placed from press descriptions, approximate within about 10 km': 'situada según descripciones de prensa, con un margen de unos 10 km',
  'US naval base on Cuban soil, held under a 1903 lease that Cuba rejects. It has an airfield (Leeward Point), a harbour and a detention camp.':
    'Base naval de Estados Unidos en suelo cubano, ocupada en virtud de un arrendamiento de 1903 que Cuba rechaza. Tiene un aeródromo (Leeward Point), un puerto y un centro de detención.',
  'Naval Air Station Key West': 'Estación Aeronaval de Cayo Hueso',
  'US Navy airfield 90 nautical miles from Havana, used by fighters and patrol aircraft.':
    'Aeródromo de la Marina de Estados Unidos a 90 millas náuticas de La Habana, usado por cazas y aviones de patrulla.',
  'Homestead Air Reserve Base': 'Base Aérea de la Reserva de Homestead',
  'US Air Force Reserve fighter base south of Miami.': 'Base de cazas de la Reserva de la Fuerza Aérea de Estados Unidos, al sur de Miami.',
  'Tampa. Home of US Special Operations Command and of aerial refuelling tankers.':
    'Tampa. Sede del Mando de Operaciones Especiales de Estados Unidos y de aviones cisterna de reabastecimiento en vuelo.',
  'The main base of the Cuban air force, about 30 km south-west of Havana.': 'La base principal de la fuerza aérea cubana, a unos 30 km al suroeste de La Habana.',
  'Military transport and helicopter airfield on the coast west of Havana.': 'Aeródromo de transporte militar y de helicópteros en la costa, al oeste de La Habana.',
  'Air force base in the far west, in Pinar del Río province.': 'Base de la fuerza aérea en el extremo occidental, en la provincia de Pinar del Río.',
  'Abel Santamaría airport, shared between airlines and the air force.': 'Aeropuerto Abel Santamaría, compartido entre las aerolíneas y la fuerza aérea.',
  'Ignacio Agramonte airport, shared between airlines and the air force.': 'Aeropuerto Ignacio Agramonte, compartido entre las aerolíneas y la fuerza aérea.',
  'Frank País airport, shared with an air force fighter base.': 'Aeropuerto Frank País, compartido con una base de cazas de la fuerza aérea.',
  "Cuba's main container port, with a naval base and the Máximo Gómez power plant beside it.":
    'El principal puerto de contenedores de Cuba, con una base naval y la termoeléctrica Máximo Gómez al lado.',
  'Bay west of Mariel with a Cuban navy base.': 'Bahía al oeste de Mariel con una base de la marina cubana.',
  'Havana harbour': 'Puerto de La Habana',
  'The port of the capital. The government and the armed forces ministry sit a few km inland.':
    'El puerto de la capital. El gobierno y el ministerio de las fuerzas armadas están a unos km tierra adentro.',
  'Deep bay with a navy base, an oil refinery and the Carlos Manuel de Céspedes power plant.':
    'Bahía profunda con una base naval, una refinería de petróleo y la termoeléctrica Carlos Manuel de Céspedes.',
  'Second city, with a port, a refinery and the Renté power plant. About 70 km west of Guantánamo Bay.':
    'Segunda ciudad del país, con un puerto, una refinería y la termoeléctrica Renté. A unos 70 km al oeste de la bahía de Guantánamo.',
  "Cuba's largest signals intelligence site, with antenna fields and radomes. CSIS (Center for Strategic and International Studies), a Washington research institute, reported new construction there from satellite images.":
    'El mayor sitio de inteligencia de señales de Cuba, con campos de antenas y radomos. El CSIS (Centro de Estudios Estratégicos e Internacionales), de Washington, reportó obras nuevas allí con imágenes de satélite.',
  'Signals intelligence site on the southern edge of Havana, one of four that CSIS documented from satellite images.':
    'Sitio de inteligencia de señales en el borde sur de La Habana, uno de los cuatro que el CSIS documentó con imágenes de satélite.',
  'Site east of Santiago de Cuba where CSIS reported a large circular antenna array under construction. CSIS pointed to how close it is to Guantánamo Bay.':
    'Sitio al este de Santiago de Cuba donde el CSIS reportó un gran conjunto circular de antenas en construcción. El CSIS señaló lo cerca que está de la bahía de Guantánamo.',
  "The supertanker terminal, Cuba's main fuel depot, and the Antonio Guiteras power plant, the largest single generating unit. Failures here have blacked out the whole island.":
    'La base de supertanqueros, el principal depósito de combustible de Cuba, y la termoeléctrica Antonio Guiteras, la mayor unidad generadora del país. Las fallas aquí han dejado a toda la isla en apagón.',
  'Lidio Ramón Pérez power plant, the main plant of eastern Cuba.': 'Termoeléctrica Lidio Ramón Pérez, la principal central del oriente de Cuba.',
  '10 de Octubre power plant and the port of Nuevitas.': 'Termoeléctrica 10 de Octubre y el puerto de Nuevitas.',

  // ---------- aircraft types and ship classes (arsenal.js) ----------
  Tanker: 'Avión cisterna',
  'Refuels fighters, bombers and surveillance aircraft in flight, which lets them stay near Cuba far longer than their own fuel allows.':
    'Reabastece en vuelo a cazas, bombarderos y aviones de vigilancia, lo que les permite quedarse cerca de Cuba mucho más tiempo del que les da su propio combustible.',
  'None.': 'Ninguna.',
  'Refuels other aircraft in flight and can also carry cargo and passengers.': 'Reabastece a otras aeronaves en vuelo y también puede llevar carga y pasajeros.',
  'Maritime patrol': 'Patrulla marítima',
  'Hunts submarines and tracks ships with radar, cameras and dropped sonar buoys. Also used for general surveillance of coasts and sea lanes.':
    'Caza submarinos y sigue buques con radar, cámaras y boyas de sonar que lanza al mar. También se usa para la vigilancia general de costas y rutas marítimas.',
  'Can carry torpedoes and Harpoon anti-ship missiles.': 'Puede llevar torpedos y misiles antibuque Harpoon.',
  'Older submarine hunter and sea surveillance aircraft.': 'Avión más antiguo de caza de submarinos y de vigilancia marítima.',
  'Can carry torpedoes and anti-ship missiles.': 'Puede llevar torpedos y misiles antibuque.',
  'Signals intelligence': 'Inteligencia de señales',
  'Listens to radio, radar and communications from a distance and locates where they come from. Flights of this type usually mean someone is mapping air defences.':
    'Escucha a distancia radios, radares y comunicaciones, y localiza de dónde vienen. Los vuelos de este tipo suelen significar que alguien está levantando el mapa de las defensas aéreas.',
  'Airborne radar and control': 'Radar y control aerotransportados',
  'A flying radar station that tracks aircraft for hundreds of miles and directs fighters. Its presence means air operations are being watched or managed.':
    'Una estación de radar voladora que sigue aeronaves a cientos de millas y dirige a los cazas. Su presencia significa que se están vigilando o dirigiendo operaciones aéreas.',
  'Airborne radar': 'Radar aerotransportado',
  'Carrier-based radar aircraft that watches the air and sea around a naval group. Seeing one suggests an aircraft carrier is within range.':
    'Avión radar embarcado en portaaviones que vigila el aire y el mar alrededor de un grupo naval. Ver uno sugiere que hay un portaaviones a su alcance.',
  'Airborne command post': 'Puesto de mando aéreo',
  'Relays orders to US nuclear forces and can act as a command post in the air.': 'Retransmite órdenes a las fuerzas nucleares de Estados Unidos y puede servir de puesto de mando en el aire.',
  'MQ-4C Triton or RQ-4 Global Hawk': 'MQ-4C Triton o RQ-4 Global Hawk',
  'Surveillance drone': 'Dron de vigilancia',
  'Flies very high for a day or more, watching large areas of sea and coast with radar and cameras.':
    'Vuela muy alto durante un día o más, vigilando grandes zonas de mar y de costa con radar y cámaras.',
  'Armed drone': 'Dron armado',
  'Long-endurance surveillance with cameras and radar, and can strike what it finds.': 'Vigilancia de larga duración con cámaras y radar, y puede atacar lo que encuentra.',
  'Can carry Hellfire missiles and guided bombs.': 'Puede llevar misiles Hellfire y bombas guiadas.',
  'High-altitude reconnaissance': 'Reconocimiento a gran altitud',
  'Photographs and listens from above 70,000 feet.': 'Fotografía y escucha desde más de 70,000 pies de altura.',
  'King Air 350 (MC-12 type)': 'King Air 350 (tipo MC-12)',
  'Light surveillance': 'Vigilancia ligera',
  'Often fitted with cameras and listening gear for watching a small area.': 'A menudo va equipado con cámaras y equipos de escucha para vigilar una zona pequeña.',
  'Heavy transport': 'Transporte pesado',
  'Moves troops, vehicles and heavy cargo over long distances. Many of these arriving in one place is how a build-up shows.':
    'Mueve tropas, vehículos y carga pesada a largas distancias. Una concentración de fuerzas se nota cuando muchos de estos llegan a un mismo lugar.',
  'The largest US transport: carries tanks, helicopters and outsize cargo.': 'El mayor avión de transporte de Estados Unidos: lleva tanques, helicópteros y carga de gran tamaño.',
  Transport: 'Transporte',
  'Carries troops and cargo into short or rough airfields. Some versions are rescue aircraft, tankers or gunships.':
    'Lleva tropas y carga a pistas cortas o sin preparar. Algunas versiones son aviones de rescate, cisternas o cañoneros.',
  'Usually none. The AC-130 gunship version carries cannon.': 'Normalmente ninguna. La versión cañonera AC-130 lleva cañones.',
  'Carrier delivery': 'Enlace con portaaviones',
  'Ferries people and supplies between shore and an aircraft carrier. Seeing one suggests a carrier is nearby.':
    'Lleva personas y suministros entre tierra y un portaaviones. Ver uno sugiere que hay un portaaviones cerca.',
  'Navy and Air Force passenger and cargo transport based on the Boeing 737.': 'Avión de transporte de pasajeros y carga de la Marina y la Fuerza Aérea, basado en el Boeing 737.',
  'Coast Guard transport': 'Transporte de la Guardia Costera',
  'Coast Guard patrol and transport aircraft, used for search and for watching the sea.': 'Avión de patrulla y transporte de la Guardia Costera, usado para búsqueda y para vigilar el mar.',
  'Coast Guard patrol': 'Patrulla de la Guardia Costera',
  'Coast Guard search and patrol aircraft.': 'Avión de búsqueda y patrulla de la Guardia Costera.',
  'Gulfstream V (C-37 type)': 'Gulfstream V (tipo C-37)',
  'Government transport': 'Transporte gubernamental',
  'Carries senior officials and commanders.': 'Lleva a altos funcionarios y mandos militares.',
  'Cessna Citation (UC-35 type)': 'Cessna Citation (tipo UC-35)',
  'Small jet for moving officials and staff.': 'Jet pequeño para trasladar a funcionarios y personal.',
  'Customs patrol': 'Patrulla de aduanas',
  'Often flown by US Customs and Border Protection to watch the sea with radar.': 'A menudo lo opera la Oficina de Aduanas y Protección Fronteriza de Estados Unidos para vigilar el mar con radar.',
  Bomber: 'Bombardero',
  'Long-range bomber that can launch cruise missiles from far outside defended airspace.':
    'Bombardero de largo alcance que puede lanzar misiles de crucero desde muy lejos del espacio aéreo defendido.',
  'Cruise missiles and a large load of guided and unguided bombs.': 'Misiles de crucero y una gran carga de bombas guiadas y no guiadas.',
  'Fast long-range bomber.': 'Bombardero rápido de largo alcance.',
  'Stand-off cruise missiles and guided bombs.': 'Misiles de crucero de lanzamiento a distancia y bombas guiadas.',
  'Stealth bomber': 'Bombardero furtivo',
  'Built to get through air defences unseen.': 'Hecho para atravesar las defensas aéreas sin ser visto.',
  'Guided bombs, including the heaviest bunker busters.': 'Bombas guiadas, incluidas las antibúnker más pesadas.',
  Fighter: 'Caza',
  'Air combat and strikes on ground targets.': 'Combate aéreo y ataques a objetivos en tierra.',
  'Air-to-air missiles, guided bombs, a cannon.': 'Misiles aire-aire, bombas guiadas, un cañón.',
  'Air superiority, and in the E version long-range strike.': 'Superioridad aérea y, en la versión E, ataque a larga distancia.',
  'Carrier fighter': 'Caza embarcado',
  'Navy fighter and strike aircraft. Seeing them suggests a carrier or a naval air station is involved.':
    'Caza y avión de ataque de la Marina. Verlos sugiere que participa un portaaviones o una base aeronaval.',
  'Air-to-air missiles, anti-ship missiles, guided bombs.': 'Misiles aire-aire, misiles antibuque, bombas guiadas.',
  'Stealth fighter': 'Caza furtivo',
  'Hard for radar to see. Used to open the way through air defences and for strikes.': 'Difícil de ver para el radar. Se usa para abrir paso entre las defensas aéreas y para ataques.',
  'Air-to-air missiles and guided bombs, carried inside.': 'Misiles aire-aire y bombas guiadas, que lleva en bodegas internas.',
  'Air superiority fighter.': 'Caza de superioridad aérea.',
  'Air-to-air missiles, a cannon, small guided bombs.': 'Misiles aire-aire, un cañón, bombas guiadas pequeñas.',
  'Attack aircraft': 'Avión de ataque',
  'Supports troops on the ground at low level.': 'Apoya a las tropas en tierra volando a baja altura.',
  'A 30 mm cannon, missiles, bombs.': 'Un cañón de 30 mm, misiles, bombas.',
  'H-60 Black Hawk or Seahawk': 'H-60 Black Hawk o Seahawk',
  Helicopter: 'Helicóptero',
  'Carries troops, does rescue, and in Navy versions hunts submarines and small boats.': 'Lleva tropas, hace rescates y, en las versiones de la Marina, caza submarinos y embarcaciones pequeñas.',
  'Depends on version: machine guns, Hellfire missiles, torpedoes.': 'Depende de la versión: ametralladoras, misiles Hellfire, torpedos.',
  'Coast Guard helicopter': 'Helicóptero de la Guardia Costera',
  'Short-range rescue and patrol helicopter.': 'Helicóptero de rescate y patrulla de corto alcance.',
  'Usually none. Some carry a machine gun.': 'Normalmente ninguna. Algunos llevan una ametralladora.',
  'Heavy helicopter': 'Helicóptero pesado',
  'Lifts troops, artillery and supplies.': 'Transporta tropas, artillería y suministros.',
  'Machine guns.': 'Ametralladoras.',
  'The largest US helicopter: moves troops and heavy loads from ship to shore, and sweeps mines in one version.':
    'El mayor helicóptero de Estados Unidos: mueve tropas y cargas pesadas del buque a la costa y, en una versión, barre minas.',
  Tiltrotor: 'Convertiplano',
  'Takes off like a helicopter and flies like an aeroplane, carrying about two dozen troops from ship to shore.':
    'Despega como un helicóptero y vuela como un avión, y lleva unas dos docenas de efectivos del buque a la costa.',
  'A machine gun.': 'Una ametralladora.',
  'Expeditionary sea base (Lewis B. Puller class)': 'Base marítima expedicionaria (clase Lewis B. Puller)',
  'Room for about 250 embarked troops, beside its civilian crew.': 'Espacio para unos 250 efectivos embarcados, además de su tripulación civil.',
  'A very large ship with a flight deck and space for helicopters, small boats and a few hundred troops. It serves as a base at sea for special operations, mine clearing and helicopter raids.':
    'Un buque muy grande con cubierta de vuelo y espacio para helicópteros, embarcaciones pequeñas y unos cientos de efectivos. Sirve de base en el mar para operaciones especiales, limpieza de minas e incursiones con helicópteros.',
  'Lightly armed with machine guns. It launches other forces and does not fire missiles itself.': 'Lleva solo ametralladoras. Sirve para desplegar a otras fuerzas y no dispara misiles por sí mismo.',
  'About 5,000 sailors and aircrew, no landing force. Its strike missiles are carried by its aircraft.':
    'Unos 5,000 marineros y tripulantes aéreos, sin fuerza de desembarco. Sus misiles de ataque los llevan sus aeronaves.',
  'Carries an air wing of roughly 60 to 75 aircraft: fighters, radar aircraft, electronic attack jets and helicopters. Travels with destroyers and a supply ship.':
    'Lleva un ala aérea de entre 60 y 75 aeronaves, aproximadamente: cazas, aviones radar, aviones de ataque electrónico y helicópteros. Navega con destructores y un buque de suministro.',
  'Its aircraft are the weapon. The ship itself has only short-range defensive missiles and guns.': 'Sus aeronaves son el arma. El buque solo tiene misiles defensivos de corto alcance y cañones.',
  'About 1,700 Marines, beside a crew of about 1,100.': 'Unos 1,700 infantes de marina, además de una tripulación de unos 1,100.',
  'Looks like a small carrier. Carries well over a thousand Marines with helicopters, Osprey tiltrotors and F-35B jets, and landing craft in most of the class.':
    'Parece un portaaviones pequeño. Lleva bastante más de mil infantes de marina con helicópteros, convertiplanos Osprey y aviones F-35B, y lanchas de desembarco en la mayoría de los buques de la clase.',
  'Short-range defensive missiles and guns. Its Marines and aircraft are the striking force.':
    'Misiles defensivos de corto alcance y cañones. Sus infantes de marina y sus aeronaves son la fuerza de ataque.',
  'About 700 Marines.': 'Unos 700 infantes de marina.',
  'Carries several hundred Marines, their vehicles, landing craft and a few helicopters to put ashore.':
    'Lleva varios cientos de infantes de marina, sus vehículos, lanchas de desembarco y algunos helicópteros para ponerlos en tierra.',
  'Short-range defensive missiles and guns.': 'Misiles defensivos de corto alcance y cañones.',
  'Guided-missile destroyer (Arleigh Burke class)': 'Destructor de misiles guiados (clase Arleigh Burke)',
  '90 or 96 launch cells, depending on the version, shared between cruise missiles and air defence missiles. Crew about 320.':
    '90 o 96 celdas de lanzamiento, según la versión, repartidas entre misiles de crucero y misiles de defensa aérea. Tripulación de unos 320.',
  'The main US warship. Its Aegis radar tracks aircraft and missiles over a wide area and it can shoot them down, strike land targets and hunt submarines.':
    'El principal buque de guerra de Estados Unidos. Su radar Aegis sigue aeronaves y misiles en una zona amplia, y puede derribarlos, atacar objetivos en tierra y cazar submarinos.',
  'About 90 launch cells holding Tomahawk land-attack cruise missiles and air defence missiles, plus a 5-inch gun and torpedoes. Newer ones carry two helicopters.':
    'Unas 90 celdas de lanzamiento con misiles de crucero Tomahawk de ataque a tierra y misiles de defensa aérea, además de un cañón de 5 pulgadas y torpedos. Los más nuevos llevan dos helicópteros.',
  'Guided-missile cruiser (Ticonderoga class)': 'Crucero de misiles guiados (clase Ticonderoga)',
  '122 launch cells. Crew about 330.': '122 celdas de lanzamiento. Tripulación de unos 330.',
  'Air defence command ship for a naval group.': 'Buque de mando de la defensa aérea de un grupo naval.',
  '122 launch cells for Tomahawk cruise missiles and air defence missiles, two 5-inch guns.':
    '122 celdas de lanzamiento para misiles de crucero Tomahawk y misiles de defensa aérea, y dos cañones de 5 pulgadas.',
  'Up to 8 anti-ship missiles on ships fitted with them.': 'Hasta 8 misiles antibuque en los buques que los llevan instalados.',
  'Fast, shallow-draught ship for coastal patrol, with a helicopter and drones.': 'Buque rápido y de poco calado para patrulla costera, con un helicóptero y drones.',
  'A 57 mm gun and short-range missiles. Some carry anti-ship missiles.': 'Un cañón de 57 mm y misiles de corto alcance. Algunos llevan misiles antibuque.',
  '12 cruise missile tubes on most attack submarines, 40 on the newest, up to 154 on a guided-missile submarine.':
    '12 tubos de misiles de crucero en la mayoría de los submarinos de ataque, 40 en los más nuevos y hasta 154 en un submarino de misiles guiados.',
  'Gathers intelligence unseen and can strike ships or land targets.': 'Recoge inteligencia sin ser visto y puede atacar buques u objetivos en tierra.',
  'Torpedoes and Tomahawk cruise missiles. The four guided-missile submarines carry up to 154 Tomahawks each.':
    'Torpedos y misiles de crucero Tomahawk. Los cuatro submarinos de misiles guiados llevan hasta 154 Tomahawk cada uno.',
  'Medical staff of about 1,200 when fully manned.': 'Personal médico de unos 1,200 cuando tiene la dotación completa.',
  'A floating hospital with about 1,000 beds.': 'Un hospital flotante con unas 1,000 camas.',
  'Crew of roughly 110 to 150.': 'Tripulación de entre 110 y 150, aproximadamente.',
  'Patrols, stops and boards vessels, and does rescue. The largest carry a helicopter.': 'Patrulla, detiene y aborda embarcaciones, y hace rescates. Los más grandes llevan un helicóptero.',
  'A deck gun and machine guns.': 'Un cañón de cubierta y ametralladoras.',
  'Support ship': 'Buque de apoyo',
  'Civilian crew of about 100.': 'Tripulación civil de unos 100.',
  'Carries fuel, ammunition or cargo for other ships.': 'Lleva combustible, munición o carga para otros buques.',
  'None, or machine guns.': 'Ninguna, o ametralladoras.',

  // ---------- accounts and links (directory.js) ----------
  'Cuban government': 'Gobierno cubano',
  'Miguel Díaz-Canel, president': 'Miguel Díaz-Canel, presidente',
  'Bruno Rodríguez, foreign minister': 'Bruno Rodríguez, canciller',
  'Foreign ministry': 'Ministerio de Relaciones Exteriores',
  'Carlos Fernández de Cossío, deputy foreign minister': 'Carlos Fernández de Cossío, vicecanciller',
  Presidency: 'Presidencia',
  'US government': 'Gobierno de Estados Unidos',
  'Marco Rubio, secretary of state': 'Marco Rubio, secretario de Estado',
  'State Department': 'Departamento de Estado',
  'State Department, Western Hemisphere bureau': 'Departamento de Estado, oficina del Hemisferio Occidental',
  'US Embassy in Havana': 'Embajada de Estados Unidos en La Habana',
  'US Southern Command': 'Comando Sur de Estados Unidos',
  'Reporters and outlets': 'Periodistas y medios',
  '14ymedio, independent daily': '14ymedio, diario independiente',
  'Yoani Sánchez, 14ymedio director': 'Yoani Sánchez, directora de 14ymedio',
  CiberCuba: 'CiberCuba',
  'Diario de Cuba': 'Diario de Cuba',
  CubaNet: 'CubaNet',
  elTOQUE: 'elTOQUE',
  'Mario J. Pentón, reporter': 'Mario J. Pentón, periodista',
  'Nora Gámez Torres, Miami Herald': 'Nora Gámez Torres, Miami Herald',
  'Patrick Oppmann, CNN Havana': 'Patrick Oppmann, CNN en La Habana',
  'Flight and network trackers': 'Seguimiento de vuelos y de redes',
  'Open-source intelligence, military movements': 'Inteligencia de fuentes abiertas, movimientos militares',
  'Military air movements': 'Movimientos aéreos militares',
  'Civil and military flights': 'Vuelos civiles y militares',
  'Aviation tracking': 'Seguimiento de la aviación',
  'Internet shutdown monitor': 'Monitor de cortes de internet',
  'ADS-B Exchange map': 'Mapa de ADS-B Exchange',
  'Unfiltered aircraft map centred on Cuba': 'Mapa de aeronaves sin filtros, centrado en Cuba',
  MarineTraffic: 'MarineTraffic',
  'Ships around Cuba. No free ship feed exists, so this is a link': 'Buques alrededor de Cuba. No existe una fuente gratuita de posiciones de buques, así que esto es un enlace',
  'IODA Cuba': 'IODA Cuba',
  'Internet outage detail from Georgia Tech': 'Detalle de los cortes de internet, de Georgia Tech',
  'Cloudflare Radar Cuba': 'Cloudflare Radar Cuba',
  'Internet traffic from Cuba': 'Tráfico de internet desde Cuba',
  'elTOQUE exchange rates': 'Tasas de cambio de elTOQUE',
  'Informal peso rate, a daily stress gauge': 'Tasa informal del peso, un termómetro diario de la tensión',
  'US travel advisory': 'Alerta de viaje de Estados Unidos',
  'State Department advice for Cuba': 'Consejos del Departamento de Estado para Cuba',
  'FAA notices': 'Avisos de la FAA',
  'US Federal Aviation Administration flight restrictions': 'Restricciones de vuelo de la Administración Federal de Aviación de Estados Unidos',
  'National Hurricane Center': 'Centro Nacional de Huracanes',
  'Atlantic storm outlook': 'Pronóstico de tormentas del Atlántico',

  // ---------- values that arrive as data: places, countries, kinds of ship, travel advice, relay messages, source names ----------
  destroyer: 'destructor',
  cruiser: 'crucero',
  submarine: 'submarino',
  'aircraft carrier': 'portaaviones',
  'amphibious assault ship': 'buque de asalto anfibio',
  'hospital ship': 'buque hospital',
  'expeditionary sea base': 'base marítima expedicionaria',
  cutter: 'patrullero',
  Canada: 'Canadá',
  Germany: 'Alemania',
  'Independent outlets (search)': 'Medios independientes (búsqueda)',
  'Martí Noticias (US-funded)': 'Martí Noticias (financiado por Estados Unidos)',
  'State media (search)': 'Medios estatales (búsqueda)',
  'World press (English)': 'Prensa internacional (en inglés)',
  'World press (Spanish)': 'Prensa internacional (en español)',
  'Military search': 'Búsqueda sobre lo militar',
  'timed out': 'no respondió a tiempo',
  'US Embassy Havana': 'Embajada de Estados Unidos en La Habana',
  'US travel advisories': 'Alertas de viaje de Estados Unidos',
  'Government sites (search)': 'Sitios gubernamentales (búsqueda)',
  'Statements search': 'Búsqueda de declaraciones',
  'Rumor search': 'Búsqueda de rumores',
  'Bluesky search': 'Búsqueda en Bluesky',
  'No Grok key is connected to the relay': 'no hay una clave de Grok conectada al servidor intermedio',
  'X posts are switched off in the relay settings': 'las publicaciones de X están desactivadas en la configuración del servidor intermedio',
  'No general warning': 'Sin advertencia general',
  'Avoid all travel to parts of the country': 'Evitar todo viaje a partes del país',
  'Avoid all but essential travel to parts of the country': 'Evitar los viajes no esenciales a partes del país',
  'Avoid all but essential travel': 'Evitar los viajes no esenciales',
  'Take normal security precautions': 'Tomar las precauciones normales de seguridad',
  'Exercise a high degree of caution': 'Tener mucha precaución',
  'No travel warning': 'Sin advertencia de viaje',
  'Warning about the current situation': 'Advertencia sobre la situación actual',
  'Travel warning for parts of the country': 'Advertencia de viaje para partes del país',
  'Travel warning for the whole country': 'Advertencia de viaje para todo el país',
  'Internet connectivity (IODA)': 'Conectividad a internet (IODA)',
  'Prediction markets (Polymarket)': 'Mercados de predicción (Polymarket)',
  'US travel advisory (State Department)': 'Alerta de viaje de Estados Unidos (Departamento de Estado)',
  'Airspace notices (FAA)': 'Avisos de espacio aéreo (FAA)',
  'Travel advisories (United Kingdom, Canada, Germany)': 'Consejos de viaje (Reino Unido, Canadá, Alemania)',
  'Navy ship tracker (USNI News)': 'Informe de buques de la Marina (USNI News)',
  'Aircraft snapshot': 'Captura de aeronaves',
};
