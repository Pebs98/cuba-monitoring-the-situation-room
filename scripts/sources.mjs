// Every source the collector reads. Edit this file to add, remove or fix a source.
// kind: rss (RSS or Atom feed), telegram (public channel preview page),
//       bluesky (public search), mastodon (public tag timeline),
//       grok (X posts through the xAI API; runs only when the XAI_API_KEY secret is set).
// lane: independent | state | world | official | accounts | rumor
// filter: true keeps only items that mention Cuba (for feeds that are not Cuba-only).
// keepDays: how long an item stays on the page (default 3 days).

const gnews = (q, hl = 'en-US', gl = 'US', ceid = 'US:en') =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${hl}&gl=${gl}&ceid=${ceid}`;
const ES = ['es-419', 'US', 'US:es-419'];

export const SOURCES = [
  // Independent and exile press
  { id: '14ymedio', name: '14ymedio', kind: 'rss', lane: 'independent', lang: 'es', url: 'https://www.14ymedio.com/rss/' },
  { id: 'cibercuba', name: 'CiberCuba', kind: 'rss', lane: 'independent', lang: 'es', url: 'https://www.cibercuba.com/rss.xml' },
  { id: 'ddc', name: 'Diario de Cuba', kind: 'rss', lane: 'independent', lang: 'es', url: 'https://diariodecuba.com/rss.xml' },
  { id: 'eltoque', name: 'elTOQUE', kind: 'rss', lane: 'independent', lang: 'es', url: 'https://eltoque.com/feed' },
  { id: 'havanatimes', name: 'Havana Times', kind: 'rss', lane: 'independent', lang: 'en', url: 'https://havanatimes.org/feed/' },
  { id: 'oncuba', name: 'OnCuba News', kind: 'rss', lane: 'independent', lang: 'es', url: 'https://oncubanews.com/feed/' },
  { id: 'translatingcuba', name: 'Translating Cuba', kind: 'rss', lane: 'independent', lang: 'en', url: 'https://translatingcuba.com/feed/' },
  { id: 'gnews-indep', name: 'Independent outlets (search)', kind: 'rss', lane: 'independent', lang: 'es', url: gnews('site:cubanet.org OR site:adncuba.com OR site:periodicocubano.com OR site:cubaheadlines.com when:2d', ...ES), google: true, trusted: true },
  { id: 'marti', name: 'Martí Noticias (US-funded)', kind: 'rss', lane: 'independent', lang: 'es', url: gnews('site:martinoticias.com when:2d', ...ES) },

  // Cuban state media
  { id: 'cubadebate', name: 'Cubadebate', kind: 'rss', lane: 'state', lang: 'es', url: 'https://www.cubadebate.cu/feed/' },
  { id: 'granma', name: 'Granma', kind: 'rss', lane: 'state', lang: 'es', url: 'https://www.granma.cu/feed' },
  { id: 'prensalatina', name: 'Prensa Latina', kind: 'rss', lane: 'state', lang: 'es', url: 'https://www.prensa-latina.cu/feed/', filter: true },

  { id: 'gnews-state', name: 'State media (search)', kind: 'rss', lane: 'state', lang: 'es', url: gnews('site:cubadebate.cu OR site:granma.cu OR site:acn.cu OR site:juventudrebelde.cu when:2d', ...ES), google: true, trusted: true },

  // World press, through Google News searches
  { id: 'gnews-en', name: 'World press (English)', kind: 'rss', lane: 'world', lang: 'en', url: gnews('Cuba when:1d'), google: true },
  { id: 'gnews-es', name: 'World press (Spanish)', kind: 'rss', lane: 'world', lang: 'es', url: gnews('Cuba when:1d', ...ES), google: true },
  { id: 'gnews-mil', name: 'Military search', kind: 'rss', lane: 'world', lang: 'en', url: gnews('Cuba (military OR warship OR Navy OR strike OR drone OR Pentagon OR Guantanamo OR SOUTHCOM) when:2d'), google: true },
  { id: 'gnews-grid', name: 'Power grid search', kind: 'rss', lane: 'world', lang: 'es', url: gnews('Cuba (apagón OR apagones OR "Unión Eléctrica" OR termoeléctrica) when:2d', ...ES), google: true },

  // Official statements
  { id: 'usembassy', name: 'US Embassy Havana', kind: 'rss', lane: 'official', lang: 'en', url: 'https://cu.usembassy.gov/feed/' },
  { id: 'travel', name: 'US travel advisories', kind: 'rss', lane: 'official', lang: 'en', url: 'https://travel.state.gov/_res/rss/TAsTWs.xml', filter: true, keepDays: 45 },
  { id: 'gnews-gov', name: 'Government sites (search)', kind: 'rss', lane: 'official', lang: 'en', url: gnews('Cuba (site:state.gov OR site:whitehouse.gov OR site:southcom.mil OR site:war.gov OR site:treasury.gov OR site:cubaminrex.cu) when:7d'), google: true, trusted: true, filter: true, keepDays: 7 },
  { id: 'gnews-statements', name: 'Statements search', kind: 'rss', lane: 'world', lang: 'en', url: gnews('Cuba ("State Department" OR "White House" OR Rubio OR Pentagon OR "Díaz-Canel" OR MINREX OR "United Nations") when:2d'), google: true },

  // Posts from key accounts on X
  { id: 'x-accounts', name: 'X key accounts (via Grok)', kind: 'grok', lane: 'accounts', lang: 'mul', mode: 'accounts' },

  // Rumors and unverified chatter
  { id: 'gnews-rumor', name: 'Rumor search', kind: 'rss', lane: 'rumor', lang: 'en', url: gnews('Cuba (rumor OR rumors OR rumores OR unconfirmed OR "sin confirmar" OR reportedly OR "se rumora") when:2d'), google: true },
  { id: 'reddit-cuba', name: 'Reddit r/cuba', kind: 'rss', lane: 'rumor', lang: 'en', url: 'https://www.reddit.com/r/cuba/new/.rss' },
  { id: 'x-rumors', name: 'X chatter (via Grok)', kind: 'grok', lane: 'rumor', lang: 'mul', mode: 'rumors' },
  { id: 'tg-cibercuba', name: 'Telegram: CiberCuba', kind: 'telegram', lane: 'rumor', lang: 'es', channel: 'cibercuba' },
  { id: 'tg-cubadebate', name: 'Telegram: Cubadebate', kind: 'telegram', lane: 'rumor', lang: 'es', channel: 'cubadebate' },
  { id: 'tg-une', name: 'Telegram: Havana electric company', kind: 'telegram', lane: 'rumor', lang: 'es', channel: 'EmpresaElectricaDeLaHabana' },
  { id: 'bsky', name: 'Bluesky search', kind: 'bluesky', lane: 'rumor', lang: 'es', query: 'Cuba' },
  { id: 'masto', name: 'Mastodon #cuba', kind: 'mastodon', lane: 'rumor', lang: 'en', host: 'mastodon.social', tag: 'cuba' },
];

// World-press items from these publishers count as major outlets. Others are kept but hidden by default.
export const MAJOR = [
  'reuters', 'ap news', 'associated press', 'afp', 'efe', 'bbc', 'al jazeera', 'the new york times', 'the washington post', 'the wall street journal',
  'financial times', 'bloomberg', 'the guardian', 'cnn', 'cbs news', 'nbc news', 'abc news', 'fox news', 'npr', 'pbs', 'politico', 'axios', 'the hill',
  'miami herald', 'el nuevo herald', 'el país', 'el pais', 'france 24', 'dw', 'upi', 'usa today', 'time', 'newsweek', 'the economist', 'the atlantic',
  'los angeles times', 'telemundo', 'univision', 'infobae', 'cnn en español', 'bbc mundo', 'swissinfo', 'euronews', 'sky news', 'the independent',
  'the telegraph', 'south florida sun sentinel', 'wlrn', 'local 10', 'military times', 'defense news', 'the war zone', 'twz', 'stars and stripes',
  'usni news', 'breaking defense', 'voice of america', 'voa', 'la nación', 'clarín', 'el universal', 'milenio', 'semana', 'el tiempo', 'el mundo', 'abc',
  'forbes', 'business insider', 'fortune', 'cnbc', 'msnbc', 'ms now', 'newsnation', 'the globe and mail', 'cbc', 'japan times', 'scmp',
];

// Tags applied to every item by keyword. Order matters only for display.
export const TAGS = {
  military: /\b(military|militar(es)?|warships?|buques? de guerra|destructor|destroyer|navy|armada|marines?|pentagon|pent[aá]gono|southcom|comando sur|air ?strikes?|ataque|bombardeo|invasi[oó]n|invasion|drones?|dron(es)?|misil(es)?|missiles?|troops|tropas|guant[aá]namo|minfar|aircraft carrier|portaaviones|spy plane|avi[oó]n esp[ií]a|p-8|rc-135|triton|naval blockade|bloqueo naval|covert|fuerzas armadas|armed forces)\b/i,
  power: /\b(apag[oó]n|apagones|blackouts?|power (cuts?|outages?|grid)|uni[oó]n el[eé]ctrica|termoel[eé]ctrica|guiteras|d[eé]ficit de generaci[oó]n|sistema el[eé]ctrico|electricity|fuel shortage|combustible)\b/i,
  unrest: /\b(protests?|protestas?|cacerolazos?|manifestaci[oó]n|manifestaciones|disturbios|riots?|unrest|represi[oó]n|detenidos?|arrests?|crackdown|toque de queda|curfew|presos pol[ií]ticos|political prisoners)\b/i,
  internet: /\b(internet (shutdown|outage|blackout|cut)|corte de internet|sin internet|etecsa|netblocks|conectividad)\b/i,
  migration: /\b(migrants?|migrantes?|migraci[oó]n|balseros?|rafters?|coast guard|guardia costera|deport\w*|exodus|[eé]xodo|parole)\b/i,
  sanctions: /\b(sanci[oó]n|sanciones|sanctions?|embargo|ofac|treasury|tesoro|blacklist)\b/i,
  diplomacy: /\b(embassy|embajada|diplom\w*|ambassador|embajador|talks|di[aá]logo|negotiat\w*|negocia\w*|rubio|state department|departamento de estado|united nations|naciones unidas)\b/i,
  aviation: /\b(airspace|espacio a[eé]reo|notam|flights? (cancel\w*|suspend\w*)|vuelos? (cancel\w*|suspend\w*)|airlines?|aerol[ií]neas?|airport|aeropuerto)\b/i,
};

// A recent item matching this is shown in the Flash lane. Keyword match only, not verification.
export const FLASH = /\b(air ?strikes?|strikes? (on|against|in) cuba|ataque (a|contra|en) cuba|invasi[oó]n|invasion|bombard\w*|warships?|buques? de guerra|portaaviones|aircraft carrier|naval blockade|bloqueo naval|evacuat\w*|evacuaci[oó]n|airspace clos\w*|closes? (its )?airspace|cierre del espacio a[eé]reo|notam|martial law|ley marcial|state of emergency|estado de emergencia|estado de guerra|movilizaci[oó]n general|desconexi[oó]n total|total blackout|nationwide blackout|apag[oó]n (general|total|masivo|nacional)|colapso (total )?del (sen|sistema)|internet shutdown|corte de internet|toque de queda|curfew|coup|golpe de estado|breaking|urgente|[uú]ltima hora|shots fired|disparos|explosi[oó]n|explosions?|ordered departure|do not travel|military action|acci[oó]n militar)\b/i;
