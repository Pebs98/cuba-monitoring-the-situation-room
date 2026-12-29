// Fixed sites drawn on the map: bases, airfields, ports, listening stations, fuel and power.
// Everything here is from open public sources. A site being marked says nothing about whether it
// would be struck: these are the places analysts and reporters name when they discuss Cuba's
// military and its weak points.
//
// Where each position comes from (src):
//   oa    OurAirports, an open airfield database. Position of the airfield itself.
//   gppd  Global Power Plant Database (World Resources Institute). Position of the plant itself.
//   town  The site is placed at the town it is reported in or next to, so it may be a few km off.
//   est   Placed from press descriptions of where it is. Treat as approximate, within about 10 km.

export const SITE_KINDS = {
  us: 'US base',
  air: 'Cuban military airfield',
  naval: 'Naval base or port',
  ears: 'Listening or radar site',
  power: 'Fuel and power',
};

export const SITE_SOURCE = {
  oa: 'airfield position from OurAirports',
  gppd: 'plant position from the Global Power Plant Database',
  town: 'placed at the town it is reported in, so it may be a few km off',
  est: 'placed from press descriptions, approximate within about 10 km',
};

export const SITES = [
  // United States
  { n: 'Guantánamo Bay', kind: 'us', lat: 19.9065, lon: -75.2071, src: 'oa', label: 1, left: 1, area: 6, note: 'US naval base on Cuban soil, held under a 1903 lease that Cuba rejects. It has an airfield (Leeward Point), a harbour and a detention camp.' },
  { n: 'Naval Air Station Key West', kind: 'us', lat: 24.5758, lon: -81.6889, src: 'oa', label: 1, note: 'US Navy airfield 90 nautical miles from Havana, used by fighters and patrol aircraft.' },
  { n: 'Homestead Air Reserve Base', kind: 'us', lat: 25.4886, lon: -80.3836, src: 'oa', note: 'US Air Force Reserve fighter base south of Miami.' },
  { n: 'MacDill Air Force Base', kind: 'us', lat: 27.8493, lon: -82.5212, src: 'oa', note: 'Tampa. Home of US Special Operations Command and of aerial refuelling tankers.' },

  // Cuban military airfields
  { n: 'San Antonio de los Baños', kind: 'air', lat: 22.8715, lon: -82.5093, src: 'oa', note: 'The main base of the Cuban air force, about 30 km south-west of Havana.' },
  { n: 'Playa Baracoa', kind: 'air', lat: 23.0328, lon: -82.5794, src: 'oa', note: 'Military transport and helicopter airfield on the coast west of Havana.' },
  { n: 'San Julián', kind: 'air', lat: 22.1005, lon: -84.1574, src: 'oa', note: 'Air force base in the far west, in Pinar del Río province.' },
  { n: 'Santa Clara', kind: 'air', lat: 22.4922, lon: -79.9431, src: 'oa', note: 'Abel Santamaría airport, shared between airlines and the air force.' },
  { n: 'Camagüey', kind: 'air', lat: 21.4199, lon: -77.848, src: 'oa', note: 'Ignacio Agramonte airport, shared between airlines and the air force.' },
  { n: 'Holguín', kind: 'air', lat: 20.7851, lon: -76.3155, src: 'oa', note: 'Frank País airport, shared with an air force fighter base.' },

  // Naval bases and ports
  { n: 'Mariel', kind: 'naval', lat: 22.9898, lon: -82.7542, src: 'town', note: "Cuba's main container port, with a naval base and the Máximo Gómez power plant beside it." },
  { n: 'Cabañas', kind: 'naval', lat: 22.9794, lon: -82.9221, src: 'town', note: 'Bay west of Mariel with a Cuban navy base.' },
  { n: 'Havana harbour', kind: 'naval', lat: 23.14, lon: -82.345, src: 'est', note: "The port of the capital. The government and the armed forces ministry sit a few km inland." },
  { n: 'Cienfuegos', kind: 'naval', lat: 22.1468, lon: -80.4481, src: 'town', note: 'Deep bay with a navy base, an oil refinery and the Carlos Manuel de Céspedes power plant.' },
  { n: 'Santiago de Cuba', kind: 'naval', lat: 20.0229, lon: -75.8217, src: 'town', note: 'Second city, with a port, a refinery and the Renté power plant. About 70 km west of Guantánamo Bay.' },

  // Listening and radar sites
  { n: 'Bejucal', kind: 'ears', lat: 22.9283, lon: -82.3888, src: 'town', note: "Cuba's largest signals intelligence site, with antenna fields and radomes. CSIS (Center for Strategic and International Studies), a Washington research institute, reported new construction there from satellite images." },
  { n: 'Wajay', kind: 'ears', lat: 23.004, lon: -82.425, src: 'est', note: 'Signals intelligence site on the southern edge of Havana, one of four that CSIS documented from satellite images.' },
  { n: 'Calabazar', kind: 'ears', lat: 23.016, lon: -82.365, src: 'est', note: 'Signals intelligence site on the southern edge of Havana, one of four that CSIS documented from satellite images.' },
  { n: 'El Salao', kind: 'ears', lat: 20.03, lon: -75.72, src: 'est', note: 'Site east of Santiago de Cuba where CSIS reported a large circular antenna array under construction. CSIS pointed to how close it is to Guantánamo Bay.' },

  // Fuel and power
  { n: 'Matanzas', kind: 'power', lat: 23.0687, lon: -81.5379, src: 'gppd', note: "The supertanker terminal, Cuba's main fuel depot, and the Antonio Guiteras power plant, the largest single generating unit. Failures here have blacked out the whole island." },
  { n: 'Felton', kind: 'power', lat: 20.7408, lon: -75.655, src: 'gppd', note: 'Lidio Ramón Pérez power plant, the main plant of eastern Cuba.' },
  { n: 'Nuevitas', kind: 'power', lat: 21.5656, lon: -77.2711, src: 'gppd', note: '10 de Octubre power plant and the port of Nuevitas.' },
];

// Towns a strike report can be pinned to. A strike is drawn at the town its report names, not at the
// exact spot, which reports rarely give.
export const STRIKE_PLACES = {
  'Havana': [23.135, -82.345],
  'Mariel': [22.99, -82.75],
  'Matanzas': [23.04, -81.58],
  'Varadero': [23.15, -81.25],
  'Cienfuegos': [22.15, -80.44],
  'Santa Clara': [22.41, -79.96],
  'Camagüey': [21.38, -77.92],
  'Holguín': [20.89, -76.26],
  'Santiago de Cuba': [20.02, -75.83],
  'Guantánamo': [20.14, -75.21],
  'Pinar del Río': [22.42, -83.7],
  'San Antonio de los Baños': [22.87, -82.51],
  'Bejucal': [22.93, -82.39],
  'Cabañas': [22.98, -82.92],
  'Nuevitas': [21.55, -77.27],
  'Moa': [20.66, -74.94],
  'Isla de la Juventud': [21.75, -82.85],
  'Sancti Spíritus': [21.93, -79.44],
  'Ciego de Ávila': [21.84, -78.76],
  'Las Tunas': [20.96, -76.95],
  'Bayamo': [20.38, -76.64],
  'Manzanillo': [20.34, -77.12],
  'San Julián': [22.1, -84.15],
  'Artemisa': [22.81, -82.76],
  'Güines': [22.84, -82.03],
  'Baracoa': [20.35, -74.5],
};

// Strikes a government has confirmed in its own words. Kept here so the marker stays after the post
// that announced it has aged out of the feed.
export const CONFIRMED_STRIKES = [
  { place: 'Havana', target: 'naval shipyard', handle: 'DeptofWar', ts: '2026-12-28T07:46:00.000Z', url: 'https://x.com/DeptofWar/status/2137455235761131644', quote: 'U.S. F-35s conducted precision strikes on a naval shipyard in Havana, Cuba' },
];
