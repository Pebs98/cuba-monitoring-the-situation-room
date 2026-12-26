// Aircraft type codes worth a plain-language note, and the broad role each plays.
// Codes are ICAO (International Civil Aviation Organization) type designators.

export const ROLES = {
  P8: 'P-8 Poseidon, maritime patrol', R135: 'RC-135, signals intelligence', Q4: 'RQ-4 or MQ-4C Triton, surveillance drone',
  Q9: 'MQ-9 Reaper, drone', U2: 'U-2, high-altitude reconnaissance', E3TF: 'E-3 Sentry, airborne radar', E3CF: 'E-3 Sentry, airborne radar',
  E6: 'E-6 Mercury, command post', E2: 'E-2 Hawkeye, airborne radar', K35R: 'KC-135, tanker', K35E: 'KC-135, tanker', KC46: 'KC-46, tanker',
  C17: 'C-17, heavy transport', C5M: 'C-5, heavy transport', C130: 'C-130, transport', C30J: 'C-130J, transport', C2: 'C-2, carrier delivery',
  B52: 'B-52, bomber', B1: 'B-1, bomber', B2: 'B-2, bomber', F16: 'F-16, fighter', F15: 'F-15, fighter', F18H: 'F/A-18, fighter', F18S: 'F/A-18, fighter',
  F35: 'F-35, fighter', F22: 'F-22, fighter', A10: 'A-10, attack', H60: 'H-60, helicopter', V22: 'V-22 Osprey, tiltrotor', P3: 'P-3 Orion, maritime patrol',
  DH8B: 'Dash 8, often US customs patrol', DH8C: 'Dash 8, often US customs patrol', B350: 'King Air 350, often surveillance', C40: 'C-40, transport',
  GLF5: 'Gulfstream V, often government transport', GLF6: 'Gulfstream G650', H47: 'CH-47 Chinook, helicopter', H53: 'CH-53, helicopter',
  AS65: 'MH-65 Dolphin, coast guard helicopter', C27J: 'C-27J Spartan, coast guard transport', CN35: 'HC-144, coast guard patrol', C560: 'Citation, often government transport',
};

const KIND = {
  surveillance: ['P8', 'R135', 'Q4', 'Q9', 'U2', 'E3TF', 'E3CF', 'E6', 'E2', 'P3', 'B350'],
  tanker: ['K35R', 'K35E', 'KC46'],
  combat: ['B52', 'B1', 'B2', 'F16', 'F15', 'F18H', 'F18S', 'F35', 'F22', 'A10'],
  transport: ['C17', 'C5M', 'C130', 'C30J', 'C2', 'C40', 'C27J', 'GLF5', 'C560'],
  helicopter: ['H60', 'H47', 'H53', 'V22', 'AS65'],
  patrol: ['DH8B', 'DH8C', 'CN35'],
};
const BY_TYPE = Object.fromEntries(Object.entries(KIND).flatMap(([kind, types]) => types.map((t) => [t, kind])));

// surveillance | tanker | combat | transport | helicopter | patrol | other
export const roleKind = (type) => BY_TYPE[type] || 'other';
