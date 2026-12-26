// Hand-kept lists. X (formerly Twitter) offers no free feed, so these open on X.
// Handles change: check each one, and edit this file to add or remove accounts.

export const ACCOUNTS = [
  {
    group: 'Cuban government',
    items: [
      ['DiazCanelB', 'Miguel Díaz-Canel, president'],
      ['BrunoRguezP', 'Bruno Rodríguez, foreign minister'],
      ['CubaMINREX', 'Foreign ministry'],
      ['CarlosFdeCossio', 'Carlos Fernández de Cossío, deputy foreign minister'],
      ['PresidenciaCuba', 'Presidency'],
    ],
  },
  {
    group: 'US government',
    items: [
      ['SecRubio', 'Marco Rubio, secretary of state'],
      ['StateDept', 'State Department'],
      ['WHAAsstSecty', 'State Department, Western Hemisphere bureau'],
      ['USEmbCuba', 'US Embassy in Havana'],
      ['Southcom', 'US Southern Command'],
    ],
  },
  {
    group: 'Reporters and outlets',
    items: [
      ['14ymedio', '14ymedio, independent daily'],
      ['yoanisanchez', 'Yoani Sánchez, 14ymedio director'],
      ['CiberCuba', 'CiberCuba'],
      ['DiariodeCuba', 'Diario de Cuba'],
      ['CubanetNoticias', 'CubaNet'],
      ['eltoquecom', 'elTOQUE'],
      ['MarioJPenton', 'Mario J. Pentón, reporter'],
      ['NoraGamezTorre', 'Nora Gámez Torres, Miami Herald'],
      ['PatrickOppmann', 'Patrick Oppmann, CNN Havana'],
    ],
  },
  {
    group: 'Flight and network trackers',
    items: [
      ['OSINTtechnical', 'Open-source intelligence, military movements'],
      ['aircraftspots', 'Military air movements'],
      ['CivMilAir', 'Civil and military flights'],
      ['Gerjon_', 'Aviation tracking'],
      ['netblocks', 'Internet shutdown monitor'],
    ],
  },
];

export const LINKS = [
  ['ADS-B Exchange map', 'https://globe.adsbexchange.com/?lat=21.6&lon=-79.5&zoom=6.5', 'Unfiltered aircraft map centred on Cuba'],
  ['MarineTraffic', 'https://www.marinetraffic.com/en/ais/home/centerx:-79.5/centery:21.6/zoom:6', 'Ships around Cuba. No free ship feed exists, so this is a link'],
  ['IODA Cuba', 'https://ioda.inetintel.cc.gatech.edu/country/CU', 'Internet outage detail from Georgia Tech'],
  ['Cloudflare Radar Cuba', 'https://radar.cloudflare.com/cu', 'Internet traffic from Cuba'],
  ['elTOQUE exchange rates', 'https://eltoque.com/tasas-de-cambio-de-moneda-en-cuba-hoy', 'Informal peso rate, a daily stress gauge'],
  ['US travel advisory', 'https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories/cuba-travel-advisory.html', 'State Department advice for Cuba'],
  ['FAA notices', 'https://www.faa.gov/air_traffic/publications/us_restrictions', 'US Federal Aviation Administration flight restrictions'],
  ['National Hurricane Center', 'https://www.nhc.noaa.gov/', 'Atlantic storm outlook'],
];

// The accounts whose posts the collector asks Grok for (the X search tool takes at most 10 handles).
export const X_PRIORITY = ['DiazCanelB', 'BrunoRguezP', 'CubaMINREX', 'CarlosFdeCossio', 'SecRubio', 'WHAAsstSecty', 'USEmbCuba', 'Southcom', '14ymedio', 'MarioJPenton'];
