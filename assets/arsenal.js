// What each kind of US aircraft and ship is for and what it typically carries.
// These are general, published facts about a type or class. They say nothing about what a given
// aircraft or ship has on board today, which is not public.
//
// troops:   how many troops one can carry (seats on an aircraft, embarked force on a ship).
// missiles: how many missiles one can carry at most (launch cells on a ship, a full load on an aircraft).
// wiki:     the Wikipedia article whose lead photo illustrates the type.

// Keyed by ICAO (International Civil Aviation Organization) aircraft type code.
export const AIRCRAFT = {
  K35R: { name: 'KC-135 Stratotanker', wiki: 'Boeing KC-135 Stratotanker', troops: 0, missiles: 0, role: 'Tanker', can: 'Refuels fighters, bombers and surveillance aircraft in flight, which lets them stay near Cuba far longer than their own fuel allows.', arms: 'None.' },
  K35E: { name: 'KC-135 Stratotanker', wiki: 'Boeing KC-135 Stratotanker', troops: 0, missiles: 0, role: 'Tanker', can: 'Refuels fighters, bombers and surveillance aircraft in flight, which lets them stay near Cuba far longer than their own fuel allows.', arms: 'None.' },
  KC46: { name: 'KC-46 Pegasus', wiki: 'Boeing KC-46 Pegasus', troops: 0, missiles: 0, role: 'Tanker', can: 'Refuels other aircraft in flight and can also carry cargo and passengers.', arms: 'None.' },
  P8: { name: 'P-8A Poseidon', wiki: 'Boeing P-8 Poseidon', troops: 0, missiles: 4, role: 'Maritime patrol', can: 'Hunts submarines and tracks ships with radar, cameras and dropped sonar buoys. Also used for general surveillance of coasts and sea lanes.', arms: 'Can carry torpedoes and Harpoon anti-ship missiles.' },
  P3: { name: 'P-3 Orion', wiki: 'Lockheed P-3 Orion', troops: 0, missiles: 4, role: 'Maritime patrol', can: 'Older submarine hunter and sea surveillance aircraft.', arms: 'Can carry torpedoes and anti-ship missiles.' },
  R135: { name: 'RC-135 Rivet Joint', wiki: 'Boeing RC-135', troops: 0, missiles: 0, role: 'Signals intelligence', can: 'Listens to radio, radar and communications from a distance and locates where they come from. Flights of this type usually mean someone is mapping air defences.', arms: 'None.' },
  E3TF: { name: 'E-3 Sentry', wiki: 'Boeing E-3 Sentry', troops: 0, missiles: 0, role: 'Airborne radar and control', can: 'A flying radar station that tracks aircraft for hundreds of miles and directs fighters. Its presence means air operations are being watched or managed.', arms: 'None.' },
  E3CF: { name: 'E-3 Sentry', wiki: 'Boeing E-3 Sentry', troops: 0, missiles: 0, role: 'Airborne radar and control', can: 'A flying radar station that tracks aircraft for hundreds of miles and directs fighters. Its presence means air operations are being watched or managed.', arms: 'None.' },
  E2: { name: 'E-2 Hawkeye', wiki: 'Northrop Grumman E-2 Hawkeye', troops: 0, missiles: 0, role: 'Airborne radar', can: 'Carrier-based radar aircraft that watches the air and sea around a naval group. Seeing one suggests an aircraft carrier is within range.', arms: 'None.' },
  E6: { name: 'E-6B Mercury', wiki: 'Boeing E-6 Mercury', troops: 0, missiles: 0, role: 'Airborne command post', can: 'Relays orders to US nuclear forces and can act as a command post in the air.', arms: 'None.' },
  Q4: { name: 'MQ-4C Triton or RQ-4 Global Hawk', wiki: 'Northrop Grumman MQ-4C Triton', troops: 0, missiles: 0, role: 'Surveillance drone', can: 'Flies very high for a day or more, watching large areas of sea and coast with radar and cameras.', arms: 'None.' },
  Q9: { name: 'MQ-9 Reaper', wiki: 'General Atomics MQ-9 Reaper', troops: 0, missiles: 4, role: 'Armed drone', can: 'Long-endurance surveillance with cameras and radar, and can strike what it finds.', arms: 'Can carry Hellfire missiles and guided bombs.' },
  U2: { name: 'U-2', wiki: 'Lockheed U-2', troops: 0, missiles: 0, role: 'High-altitude reconnaissance', can: 'Photographs and listens from above 70,000 feet.', arms: 'None.' },
  B350: { name: 'King Air 350 (MC-12 type)', wiki: 'Beechcraft C-12 Huron', troops: 0, missiles: 0, role: 'Light surveillance', can: 'Often fitted with cameras and listening gear for watching a small area.', arms: 'None.' },
  C17: { name: 'C-17 Globemaster III', wiki: 'Boeing C-17 Globemaster III', troops: 102, missiles: 0, role: 'Heavy transport', can: 'Moves troops, vehicles and heavy cargo over long distances. Many of these arriving in one place is how a build-up shows.', arms: 'None.' },
  C5M: { name: 'C-5M Super Galaxy', wiki: 'Lockheed C-5 Galaxy', troops: 73, missiles: 0, role: 'Heavy transport', can: 'The largest US transport: carries tanks, helicopters and outsize cargo.', arms: 'None.' },
  C130: { name: 'C-130 Hercules', wiki: 'Lockheed C-130 Hercules', troops: 92, missiles: 0, role: 'Transport', can: 'Carries troops and cargo into short or rough airfields. Some versions are rescue aircraft, tankers or gunships.', arms: 'Usually none. The AC-130 gunship version carries cannon.' },
  C30J: { name: 'C-130J Hercules', wiki: 'Lockheed Martin C-130J Super Hercules', troops: 92, missiles: 0, role: 'Transport', can: 'Carries troops and cargo into short or rough airfields. Some versions are rescue aircraft, tankers or gunships.', arms: 'Usually none. The AC-130 gunship version carries cannon.' },
  C2: { name: 'C-2 Greyhound', wiki: 'Grumman C-2 Greyhound', troops: 26, missiles: 0, role: 'Carrier delivery', can: 'Ferries people and supplies between shore and an aircraft carrier. Seeing one suggests a carrier is nearby.', arms: 'None.' },
  C40: { name: 'C-40 Clipper', wiki: 'Boeing C-40 Clipper', troops: 121, missiles: 0, role: 'Transport', can: 'Navy and Air Force passenger and cargo transport based on the Boeing 737.', arms: 'None.' },
  C27J: { name: 'C-27J Spartan', wiki: 'Alenia C-27J Spartan', troops: 0, missiles: 0, role: 'Coast Guard transport', can: 'Coast Guard patrol and transport aircraft, used for search and for watching the sea.', arms: 'None.' },
  CN35: { name: 'HC-144 Ocean Sentry', wiki: 'EADS HC-144 Ocean Sentry', troops: 0, missiles: 0, role: 'Coast Guard patrol', can: 'Coast Guard search and patrol aircraft.', arms: 'None.' },
  GLF5: { name: 'Gulfstream V (C-37 type)', wiki: 'Gulfstream C-37A', troops: 0, missiles: 0, role: 'Government transport', can: 'Carries senior officials and commanders.', arms: 'None.' },
  C560: { name: 'Cessna Citation (UC-35 type)', wiki: 'Cessna Citation V', troops: 0, missiles: 0, role: 'Government transport', can: 'Small jet for moving officials and staff.', arms: 'None.' },
  DH8B: { name: 'Dash 8', wiki: 'De Havilland Canada Dash 8', troops: 0, missiles: 0, role: 'Customs patrol', can: 'Often flown by US Customs and Border Protection to watch the sea with radar.', arms: 'None.' },
  DH8C: { name: 'Dash 8', wiki: 'De Havilland Canada Dash 8', troops: 0, missiles: 0, role: 'Customs patrol', can: 'Often flown by US Customs and Border Protection to watch the sea with radar.', arms: 'None.' },
  B52: { name: 'B-52H Stratofortress', wiki: 'Boeing B-52 Stratofortress', troops: 0, missiles: 20, role: 'Bomber', can: 'Long-range bomber that can launch cruise missiles from far outside defended airspace.', arms: 'Cruise missiles and a large load of guided and unguided bombs.' },
  B1: { name: 'B-1B Lancer', wiki: 'Rockwell B-1 Lancer', troops: 0, missiles: 24, role: 'Bomber', can: 'Fast long-range bomber.', arms: 'Stand-off cruise missiles and guided bombs.' },
  B2: { name: 'B-2 Spirit', wiki: 'Northrop B-2 Spirit', troops: 0, missiles: 16, role: 'Stealth bomber', can: 'Built to get through air defences unseen.', arms: 'Guided bombs, including the heaviest bunker busters.' },
  F16: { name: 'F-16', wiki: 'General Dynamics F-16 Fighting Falcon', troops: 0, missiles: 6, role: 'Fighter', can: 'Air combat and strikes on ground targets.', arms: 'Air-to-air missiles, guided bombs, a cannon.' },
  F15: { name: 'F-15', wiki: 'McDonnell Douglas F-15 Eagle', troops: 0, missiles: 8, role: 'Fighter', can: 'Air superiority, and in the E version long-range strike.', arms: 'Air-to-air missiles, guided bombs, a cannon.' },
  F18H: { name: 'F/A-18 Super Hornet', wiki: 'Boeing F/A-18E/F Super Hornet', troops: 0, missiles: 8, role: 'Carrier fighter', can: 'Navy fighter and strike aircraft. Seeing them suggests a carrier or a naval air station is involved.', arms: 'Air-to-air missiles, anti-ship missiles, guided bombs.' },
  F18S: { name: 'F/A-18 Super Hornet', wiki: 'Boeing F/A-18E/F Super Hornet', troops: 0, missiles: 8, role: 'Carrier fighter', can: 'Navy fighter and strike aircraft. Seeing them suggests a carrier or a naval air station is involved.', arms: 'Air-to-air missiles, anti-ship missiles, guided bombs.' },
  F35: { name: 'F-35 Lightning II', wiki: 'Lockheed Martin F-35 Lightning II', troops: 0, missiles: 4, role: 'Stealth fighter', can: 'Hard for radar to see. Used to open the way through air defences and for strikes.', arms: 'Air-to-air missiles and guided bombs, carried inside.' },
  F22: { name: 'F-22 Raptor', wiki: 'Lockheed Martin F-22 Raptor', troops: 0, missiles: 8, role: 'Stealth fighter', can: 'Air superiority fighter.', arms: 'Air-to-air missiles, a cannon, small guided bombs.' },
  A10: { name: 'A-10', wiki: 'Fairchild Republic A-10 Thunderbolt II', troops: 0, missiles: 6, role: 'Attack aircraft', can: 'Supports troops on the ground at low level.', arms: 'A 30 mm cannon, missiles, bombs.' },
  H60: { name: 'H-60 Black Hawk or Seahawk', wiki: 'Sikorsky UH-60 Black Hawk', troops: 11, missiles: 0, role: 'Helicopter', can: 'Carries troops, does rescue, and in Navy versions hunts submarines and small boats.', arms: 'Depends on version: machine guns, Hellfire missiles, torpedoes.' },
  AS65: { name: 'MH-65 Dolphin', wiki: 'Eurocopter MH-65 Dolphin', troops: 0, missiles: 0, role: 'Coast Guard helicopter', can: 'Short-range rescue and patrol helicopter.', arms: 'Usually none. Some carry a machine gun.' },
  H47: { name: 'CH-47 Chinook', wiki: 'Boeing CH-47 Chinook', troops: 33, missiles: 0, role: 'Heavy helicopter', can: 'Lifts troops, artillery and supplies.', arms: 'Machine guns.' },
  H53: { name: 'CH-53', wiki: 'Sikorsky CH-53E Super Stallion', troops: 37, missiles: 0, role: 'Heavy helicopter', can: 'The largest US helicopter: moves troops and heavy loads from ship to shore, and sweeps mines in one version.', arms: 'Machine guns.' },
  V22: { name: 'V-22 Osprey', wiki: 'Bell Boeing V-22 Osprey', troops: 24, missiles: 0, role: 'Tiltrotor', can: 'Takes off like a helicopter and flies like an aeroplane, carrying about two dozen troops from ship to shore.', arms: 'A machine gun.' },
};

// Ships are matched by words in the report, most specific first.
const SHIPS = [
  { test: /hershel|woody williams|expeditionary sea base|\besb\b|lewis b\.? puller|mobile (sea )?base|puerto m[oó]vil/i, shape: 'base', cls: 'Expeditionary sea base (Lewis B. Puller class)', wiki: 'Lewis B. Puller-class expeditionary mobile base', troops: 250, missiles: 0, count: 'Room for about 250 embarked troops, beside its civilian crew.', role: 'Floating staging base', can: 'A very large ship with a flight deck and space for helicopters, small boats and a few hundred troops. It serves as a base at sea for special operations, mine clearing and helicopter raids.', arms: 'Lightly armed with machine guns. It launches other forces and does not fire missiles itself.' },
  { test: /aircraft carrier|portaaviones|\bcvn\b|uss (gerald r\.? ford|nimitz|dwight d\.? eisenhower|harry s\.? truman|abraham lincoln|theodore roosevelt|george washington|john c\.? stennis|carl vinson|ronald reagan|george h\.? ?w\.? bush)/i, shape: 'carrier', cls: 'Aircraft carrier', wiki: 'Gerald R. Ford-class aircraft carrier', troops: 0, missiles: 0, count: 'About 5,000 sailors and aircrew, no landing force. Its strike missiles are carried by its aircraft.', role: 'Floating air base', can: 'Carries an air wing of roughly 60 to 75 aircraft: fighters, radar aircraft, electronic attack jets and helicopters. Travels with destroyers and a supply ship.', arms: 'Its aircraft are the weapon. The ship itself has only short-range defensive missiles and guns.' },
  { test: /amphibious assault|\blh[ad]\b|uss (wasp|america|iwo jima|kearsarge|bataan|tripoli|boxer|essex|makin island)|asalto anfibio/i, shape: 'amphib', cls: 'Amphibious assault ship', wiki: 'Wasp-class amphibious assault ship', troops: 1700, missiles: 0, count: 'About 1,700 Marines, beside a crew of about 1,100.', role: 'Marine landing ship', can: 'Looks like a small carrier. Carries well over a thousand Marines with helicopters, Osprey tiltrotors and F-35B jets, and landing craft in most of the class.', arms: 'Short-range defensive missiles and guns. Its Marines and aircraft are the striking force.' },
  { test: /transport dock|\blpd\b|san antonio|dock landing|\blsd\b/i, shape: 'amphib', cls: 'Amphibious transport ship', wiki: 'San Antonio-class amphibious transport dock', troops: 700, missiles: 0, count: 'About 700 Marines.', role: 'Marine landing ship', can: 'Carries several hundred Marines, their vehicles, landing craft and a few helicopters to put ashore.', arms: 'Short-range defensive missiles and guns.' },
  { test: /destroyer|destructor|\bddg\b|arleigh burke/i, shape: 'combatant', cls: 'Guided-missile destroyer (Arleigh Burke class)', wiki: 'Arleigh Burke-class destroyer', troops: 0, missiles: 96, count: '90 or 96 launch cells, depending on the version, shared between cruise missiles and air defence missiles. Crew about 320.', role: 'Surface combatant', can: 'The main US warship. Its Aegis radar tracks aircraft and missiles over a wide area and it can shoot them down, strike land targets and hunt submarines.', arms: 'About 90 launch cells holding Tomahawk land-attack cruise missiles and air defence missiles, plus a 5-inch gun and torpedoes. Newer ones carry two helicopters.' },
  { test: /cruiser|crucero|\bcg\b|ticonderoga/i, shape: 'combatant', cls: 'Guided-missile cruiser (Ticonderoga class)', wiki: 'Ticonderoga-class cruiser', troops: 0, missiles: 122, count: '122 launch cells. Crew about 330.', role: 'Surface combatant', can: 'Air defence command ship for a naval group.', arms: '122 launch cells for Tomahawk cruise missiles and air defence missiles, two 5-inch guns.' },
  { test: /littoral|\blcs\b/i, shape: 'combatant', cls: 'Littoral combat ship', wiki: 'Littoral combat ship', troops: 0, missiles: 8, count: 'Up to 8 anti-ship missiles on ships fitted with them.', role: 'Small surface combatant', can: 'Fast, shallow-draught ship for coastal patrol, with a helicopter and drones.', arms: 'A 57 mm gun and short-range missiles. Some carry anti-ship missiles.' },
  { test: /submarine|submarino|\bssg?n\b/i, shape: 'sub', cls: 'Submarine', wiki: 'Virginia-class submarine', troops: 0, missiles: 12, count: '12 cruise missile tubes on most attack submarines, 40 on the newest, up to 154 on a guided-missile submarine.', role: 'Submarine', can: 'Gathers intelligence unseen and can strike ships or land targets.', arms: 'Torpedoes and Tomahawk cruise missiles. The four guided-missile submarines carry up to 154 Tomahawks each.' },
  { test: /hospital ship|buque hospital|usns (comfort|mercy)/i, shape: 'aux', cls: 'Hospital ship', wiki: 'USNS Comfort (T-AH-20)', troops: 0, missiles: 0, count: 'Medical staff of about 1,200 when fully manned.', role: 'Medical', can: 'A floating hospital with about 1,000 beds.', arms: 'None.' },
  { test: /cutter|coast guard|guardacostas|guardia costera/i, shape: 'combatant', cls: 'Coast Guard cutter', wiki: 'Legend-class cutter', troops: 0, missiles: 0, count: 'Crew of roughly 110 to 150.', role: 'Patrol', can: 'Patrols, stops and boards vessels, and does rescue. The largest carry a helicopter.', arms: 'A deck gun and machine guns.' },
  { test: /supply|oiler|replenishment|\busns\b|carga|log[ií]stic/i, shape: 'aux', cls: 'Support ship', wiki: 'Henry J. Kaiser-class replenishment oiler', troops: 0, missiles: 0, count: 'Civilian crew of about 100.', role: 'Logistics', can: 'Carries fuel, ammunition or cargo for other ships.', arms: 'None, or machine guns.' },
];

// A named ship's own Wikipedia article, by a word or two of its name. Used only for its photo, and
// only after the page checks that the article really is about a ship in service (see shipPhoto in app.js),
// so a wrong or missing title here shows the outline instead of a wrong picture.
const NAMED = [
  [/hershel|woody williams/i, 'USS Hershel "Woody" Williams'],
  [/lewis b\.? puller/i, 'USS Lewis B. Puller (ESB-3)'],
  [/usns comfort|\bcomfort\b.*hospital|hospital.*\bcomfort\b/i, 'USNS Comfort (T-AH-20)'],
  [/usns mercy/i, 'USNS Mercy (T-AH-19)'],
  [/gerald r\.? ford/i, 'USS Gerald R. Ford'],
  [/harry s\.? truman/i, 'USS Harry S. Truman'],
  [/dwight d\.? eisenhower/i, 'USS Dwight D. Eisenhower'],
  [/george h\.? ?w\.? bush/i, 'USS George H.W. Bush'],
  [/abraham lincoln/i, 'USS Abraham Lincoln (CVN-72)'],
  [/theodore roosevelt/i, 'USS Theodore Roosevelt (CVN-71)'],
  [/george washington/i, 'USS George Washington (CVN-73)'],
  [/iwo jima/i, 'USS Iwo Jima (LHD-7)'],
  [/kearsarge/i, 'USS Kearsarge (LHD-3)'],
  [/bataan/i, 'USS Bataan (LHD-5)'],
  [/uss wasp/i, 'USS Wasp (LHD-1)'],
  [/uss america/i, 'USS America (LHA-6)'],
  [/uss tripoli/i, 'USS Tripoli (LHA-7)'],
];

// The article to ask for a named ship's photo: a listed one, or the name with its hull number when the
// report gives one, or the bare name. Returns [] for a ship with no name.
export function shipArticles(name, quote = '') {
  if (!/^(uss|usns|uscgc)\s/i.test(name)) return [];
  const clean = name.replace(/[“”]/g, '"').trim();
  const listed = NAMED.find(([re]) => re.test(clean));
  if (listed) return [listed[1]];
  const hull = quote.match(/\(((?:T-)?[A-Z]{2,4}-\d{1,4})\)/);
  return [...(hull ? [`${clean} (${hull[1]})`] : []), clean];
}

// Matched on the ship's name and stated type only. The wording of a report is too loose to classify from.
export function shipInfo(name, type) {
  const text = `${name} ${type}`;
  return SHIPS.find((s) => s.test.test(text)) || null;
}
