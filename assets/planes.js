// Live aircraft map. Reads public ADS-B (Automatic Dependent Surveillance-Broadcast) data,
// the position signal that aircraft transmit, from community receiver networks.
/* global L */
import { $, h, getJson, distNm, bearing, compass, project, pointInRing, num, link } from './util.js';
import { PLANE_RELAY } from './config.js';

const WATCH = { s: 18.5, n: 25.2, w: -86.5, e: -73 }; // box drawn on the map
const REGION = { s: 15, n: 30, w: -92, e: -68 }; // wider box for military aircraft
const POINTS = [[22.6, -82.6], [21.5, -78.6], [20.3, -74.9]]; // three 250 nautical mile circles cover the island
const TERRITORIAL_NM = 12;

const PLACES = [
  { n: 'Havana', lat: 23.113, lon: -82.366, show: 1 },
  { n: 'Varadero', lat: 23.034, lon: -81.435 },
  { n: 'Pinar del Río', lat: 22.42, lon: -83.69 },
  { n: 'Isla de la Juventud', lat: 21.835, lon: -82.784 },
  { n: 'Cienfuegos', lat: 22.15, lon: -80.414 },
  { n: 'Santa Clara', lat: 22.492, lon: -79.944, show: 1 },
  { n: 'Cayo Coco', lat: 22.461, lon: -78.328 },
  { n: 'Camagüey', lat: 21.42, lon: -77.848, show: 1 },
  { n: 'Holguín', lat: 20.785, lon: -76.315, show: 1 },
  { n: 'Santiago de Cuba', lat: 19.97, lon: -75.835, show: 1 },
  { n: 'Guantánamo Bay', lat: 19.906, lon: -75.207, show: 1, base: 'US naval base', below: 1 },
  { n: 'Key West', lat: 24.556, lon: -81.76, show: 1, base: 'US naval air station' },
  { n: 'Miami', lat: 25.79, lon: -80.29, show: 1 },
  { n: 'Nassau', lat: 25.04, lon: -77.47, show: 1 },
  { n: 'Cancún', lat: 21.04, lon: -86.87, show: 1 },
  { n: 'Grand Cayman', lat: 19.29, lon: -81.36, show: 1 },
  { n: 'Montego Bay', lat: 18.5, lon: -77.91, show: 1 },
  { n: 'Great Inagua', lat: 20.975, lon: -73.667 },
  { n: 'Port-au-Prince', lat: 18.58, lon: -72.29, show: 1 },
];

// ICAO (International Civil Aviation Organization) type codes worth a plain-language note.
const ROLES = {
  P8: 'P-8 Poseidon, maritime patrol', R135: 'RC-135, signals intelligence', Q4: 'RQ-4 or MQ-4C Triton, surveillance drone',
  Q9: 'MQ-9 Reaper, drone', U2: 'U-2, high-altitude reconnaissance', E3TF: 'E-3 Sentry, airborne radar', E3CF: 'E-3 Sentry, airborne radar',
  E6: 'E-6 Mercury, command post', E2: 'E-2 Hawkeye, airborne radar', K35R: 'KC-135, tanker', K35E: 'KC-135, tanker', KC46: 'KC-46, tanker',
  C17: 'C-17, heavy transport', C5M: 'C-5, heavy transport', C130: 'C-130, transport', C30J: 'C-130J, transport', C2: 'C-2, carrier delivery',
  B52: 'B-52, bomber', B1: 'B-1, bomber', B2: 'B-2, bomber', F16: 'F-16, fighter', F15: 'F-15, fighter', F18H: 'F/A-18, fighter', F18S: 'F/A-18, fighter',
  F35: 'F-35, fighter', F22: 'F-22, fighter', A10: 'A-10, attack', H60: 'H-60, helicopter', V22: 'V-22 Osprey, tiltrotor', P3: 'P-3 Orion, maritime patrol',
  DH8B: 'Dash 8, often US customs patrol', DH8C: 'Dash 8, often US customs patrol', B350: 'King Air 350, often surveillance', C40: 'C-40, transport',
  GLF5: 'Gulfstream V, often government transport', GLF6: 'Gulfstream G650', H47: 'CH-47 Chinook, helicopter', H53: 'CH-53, helicopter',
};
const EMERGENCY = { 7500: 'hijack code', 7600: 'radio failure code', 7700: 'general emergency code' };

const inBox = (a, b) => a.lat >= b.s && a.lat <= b.n && a.lon >= b.w && a.lon <= b.e;

// ---------- sources ----------
// Free ADS-B networks (adsb.fi, adsb.lol, OpenSky) do not let other web pages call them directly.
// So the page reads two things:
//   snapshot: data/planes.json, written by the collector every 5 to 20 minutes;
//   live:     your own relay, if PLANE_RELAY is set in config.js (see relay/README.md),
//             which serves the same data fresh every 20 seconds.

function fromReadsb(a, at, forceMil) {
  const ground = a.alt_baro === 'ground';
  return {
    hex: String(a.hex || '').replace('~', '').toLowerCase(),
    call: (a.flight || '').trim(),
    reg: a.r || '',
    type: a.t || '',
    desc: a.desc || '',
    lat: a.lat,
    lon: a.lon,
    alt: ground ? 0 : typeof a.alt_baro === 'number' ? a.alt_baro : a.alt_geom ?? null,
    ground,
    gs: a.gs ?? null,
    track: a.track ?? a.true_heading ?? null,
    squawk: a.squawk || '',
    mil: forceMil || !!((a.dbFlags || 0) & 1),
    at,
  };
}

const relay = {
  name: 'the relay (adsb.fi data)',
  interval: 20,
  async fetch() {
    const j = await getJson(`${PLANE_RELAY.replace(/\/$/, '')}/cuba`);
    // The feed only runs while someone is watching, so right after opening the page it is still starting.
    if (j.ageMs == null || j.ageMs > 150000) throw new Error('starting');
    const at = Date.now() - j.ageMs;
    return (j.ac || []).filter((a) => a.lat != null).map((a) => fromReadsb(a, at - (a.seen_pos || 0) * 1000));
  },
};

const LIVE = PLANE_RELAY ? relay : null;

// ---------- classification ----------

function classify(a) {
  const hex = parseInt(a.hex, 16);
  if (EMERGENCY[a.squawk]) return 'emergency';
  if (a.mil || (hex >= 0xadf7c8 && hex <= 0xafffff)) return 'mil'; // second test: US military address block
  if ((hex >= 0x0b0000 && hex <= 0x0b0fff) || /^CU-/i.test(a.reg)) return 'cuban'; // Cuba's address block
  return 'civil';
}

const CLASS_LABEL = { emergency: 'Emergency code', mil: 'Military', cuban: 'Cuban-registered', civil: 'Civil' };
const ORDER = { emergency: 0, mil: 1, cuban: 2, civil: 3 };

// ---------- map ----------

const PLANE_PATH = 'M12 1.5 13.6 9 21.5 13.2V15.1L13.6 13 13.1 19 15.7 20.9V22.3L12 21.3 8.3 22.3V20.9L10.9 19 10.4 13 2.5 15.1V13.2L10.4 9Z';

export function initPlanes({ onStats }) {
  const map = L.map('map', {
    zoomSnap: 0.25, minZoom: 4.5, maxZoom: 11, zoomControl: true, attributionControl: true,
    maxBounds: [[11, -98], [34, -62]], maxBoundsViscosity: 0.8,
  });
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution('Coastlines: Natural Earth');
  map.fitBounds([[19.2, -85.4], [24.8, -73.6]]);

  let cubaRings = [];
  let cubaVerts = [];
  getJson('data/basemap.json', { timeout: 30000 })
    .then((geo) => {
      const css = getComputedStyle(document.documentElement);
      const v = (name) => css.getPropertyValue(name).trim();
      L.geoJSON(geo, {
        interactive: false,
        style: (f) =>
          f.properties.a3 === 'CUB'
            ? { color: v('--coast-cuba'), weight: 1.2, fillColor: v('--land-cuba'), fillOpacity: 1 }
            : { color: v('--coast'), weight: 0.8, fillColor: v('--land'), fillOpacity: 1 },
      }).addTo(map).bringToBack();
      const cuba = geo.features.find((f) => f.properties.a3 === 'CUB');
      cubaRings = cuba.geometry.coordinates.map((p) => p[0]);
      cubaVerts = cubaRings.flat();
      render();
    })
    .catch(() => $('#map-status').append(' Base map failed to load.'));

  // Board furniture: a latitude and longitude grid, range rings around Havana, and a slow radar sweep.
  const HAVANA = [23.113, -82.366];
  for (let lat = 12; lat <= 34; lat += 2) L.polyline([[lat, -98], [lat, -62]], { className: 'graticule', interactive: false }).addTo(map);
  for (let lon = -98; lon <= -62; lon += 2) L.polyline([[11, lon], [34, lon]], { className: 'graticule', interactive: false }).addTo(map);
  for (const nm of [100, 200, 300]) {
    L.circle(HAVANA, { radius: nm * 1852, className: 'ring-nm', interactive: false }).addTo(map);
    L.marker([HAVANA[0] + nm / 60, HAVANA[1]], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'ringlabel', html: `<span>${nm} nm</span>`, iconSize: [0, 0] }) }).addTo(map);
  }
  L.marker(HAVANA, { interactive: false, keyboard: false, zIndexOffset: -1000, icon: L.divIcon({ className: 'sweep', html: '<i></i>', iconSize: [0, 0] }) }).addTo(map);
  L.rectangle([[WATCH.s, WATCH.w], [WATCH.n, WATCH.e]], { className: 'watchbox', interactive: false }).addTo(map);

  for (const p of PLACES.filter((p) => p.show)) {
    L.marker([p.lat, p.lon], {
      interactive: false, keyboard: false,
      icon: L.divIcon({ className: `place${p.base ? ' place-base' : ''}${p.below ? ' place-below' : ''}`, html: `<i></i><span>${p.n}${p.base ? `<em>${p.base}</em>` : ''}</span>`, iconSize: [0, 0] }),
    }).addTo(map);
  }

  const quakeLayer = L.layerGroup().addTo(map);
  const trailLayer = L.layerGroup().addTo(map);
  const acLayer = L.layerGroup().addTo(map);

  const craft = new Map(); // hex -> { a, cls, marker, trail, line, over }
  let selected = null;
  let timer = null;
  const live = { list: null, at: 0, error: '', fails: 0, next: 0 };
  const snap = { list: null, at: 0, fetched: 0, meta: new Map() };
  const liveOk = () => !!live.list && Date.now() - live.at < 150000;
  const snapOk = () => !!snap.list && Date.now() - snap.at < 45 * 60000;

  function overCuba(lat, lon) {
    if (!cubaRings.length || lat < 19.5 || lat > 23.6 || lon < -85.3 || lon > -73.8) return false;
    if (cubaRings.some((r) => pointInRing(lat, lon, r))) return true;
    for (let i = 0; i < cubaVerts.length; i += 2) if (distNm(lat, lon, cubaVerts[i][1], cubaVerts[i][0]) < TERRITORIAL_NM) return true;
    return false;
  }

  function where(a) {
    let best = null;
    for (const p of PLACES) {
      const d = distNm(a.lat, a.lon, p.lat, p.lon);
      if (!best || d < best.d) best = { p, d };
    }
    if (best.d < 6) return `over ${best.p.n}`;
    return `${Math.round(best.d)} nm ${compass(bearing(best.p.lat, best.p.lon, a.lat, a.lon))} of ${best.p.n}`;
  }

  function iconFor(c) {
    const a = c.a;
    const glyph =
      a.track == null
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5"/></svg>'
        : `<svg viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${Math.round(a.track)}deg)"><path d="${PLANE_PATH}"/></svg>`;
    const label = c.cls !== 'civil' || selected === a.hex ? `<span>${escapeHtml(a.call || a.reg || a.hex.toUpperCase())}</span>` : '';
    return L.divIcon({ className: `ac ac-${c.cls}${selected === a.hex ? ' ac-sel' : ''}${a.old ? ' ac-old' : ''}`, html: glyph + label, iconSize: [22, 22], iconAnchor: [11, 11] });
  }

  function apply(list) {
    const seen = new Set();
    for (const a of list) {
      if (!a.hex || a.lat == null) continue;
      seen.add(a.hex);
      let c = craft.get(a.hex);
      const cls = classify(a);
      if (!c) {
        c = { a, cls, trail: [], marker: null, line: null, over: false };
        craft.set(a.hex, c);
        c.marker = L.marker([a.lat, a.lon], { icon: iconFor(c), keyboard: false, zIndexOffset: cls === 'civil' ? 0 : 500 })
          .on('click', () => select(a.hex))
          .addTo(acLayer);
      }
      c.a = a;
      c.cls = cls;
      c.over = overCuba(a.lat, a.lon);
      const last = c.trail[c.trail.length - 1];
      if (!last || last[0] !== a.lat || last[1] !== a.lon) c.trail.push([a.lat, a.lon]);
      if (c.trail.length > 60) c.trail.shift();
      c.marker.setLatLng([a.lat, a.lon]).setIcon(iconFor(c));
      // Leaflet treats tooltip strings as HTML, so outside text is escaped first.
      c.marker.bindTooltip(escapeHtml(`${a.call || a.hex.toUpperCase()} · ${a.type || 'type unknown'} · ${a.ground ? 'on ground' : a.alt != null ? `${num(a.alt)} ft` : 'altitude unknown'}`), { direction: 'top', offset: [0, -10] });
    }
    for (const [hex, c] of craft) {
      if (!seen.has(hex)) {
        c.marker.remove();
        c.line?.remove();
        craft.delete(hex);
        if (selected === hex) selected = null;
      }
    }
    render();
  }

  // Live positions first, with type and military flags filled in from the snapshot.
  // Aircraft only the snapshot saw are added dimmed, at their last known position.
  function merge() {
    const list = [];
    const seen = new Set();
    const isLive = liveOk();
    if (isLive) {
      for (const a of live.list) {
        const m = snap.meta.get(a.hex);
        list.push(m ? { ...a, reg: a.reg || m.reg, type: a.type || m.type, desc: a.desc || m.desc, mil: a.mil || m.mil } : a);
        seen.add(a.hex);
      }
    }
    if (snapOk()) for (const a of snap.list) if (!seen.has(a.hex)) list.push({ ...a, old: isLive });
    apply(list);
  }

  function drawTrails() {
    for (const c of craft.values()) {
      const want = c.cls === 'mil' || c.cls === 'emergency' || selected === c.a.hex;
      if (want && c.trail.length > 1) {
        if (!c.line) c.line = L.polyline(c.trail, { className: `trail trail-${c.cls}`, weight: 1.5, interactive: false }).addTo(trailLayer);
        else c.line.setLatLngs(c.trail);
      } else if (c.line) {
        c.line.remove();
        c.line = null;
      }
    }
  }

  function select(hex) {
    const prev = selected;
    selected = selected === hex ? null : hex;
    for (const k of [prev, selected]) {
      const c = k && craft.get(k);
      if (c) c.marker.setIcon(iconFor(c));
    }
    render();
    const c = selected && craft.get(selected);
    if (c && !map.getBounds().contains([c.a.lat, c.a.lon])) map.panTo([c.a.lat, c.a.lon]);
  }

  function render() {
    drawTrails();
    const all = [...craft.values()].sort((x, y) => ORDER[x.cls] - ORDER[y.cls] || (x.a.call || 'zz').localeCompare(y.a.call || 'zz'));
    const isLive = liveOk();
    // While live, aircraft known only from the older snapshot are drawn dimmed but not counted.
    const counted = all.filter((c) => !c.a.old);
    const mil = counted.filter((c) => c.cls === 'mil');
    const inWatch = counted.filter((c) => inBox(c.a, WATCH));
    const hasSnap = snapOk();
    const snapMin = Math.max(0, Math.round((Date.now() - snap.at) / 60000));

    const status = $('#map-status');
    status.className = `status ${isLive ? 'is-good' : hasSnap ? 'is-warn' : 'is-bad'}`;
    status.textContent = isLive
      ? `Live from ${LIVE.name}, refreshed every ${LIVE.interval} s`
      : hasSnap
        ? LIVE
          ? live.error === 'starting' || !live.error
            ? `Snapshot ${snapMin} min old. The live feed is starting: it begins within 5 to 15 minutes of opening the page and runs while the page stays open.`
            : `Snapshot ${snapMin} min old. Live relay not answering (${live.error}).`
          : `Snapshot ${snapMin} min old. Positions update every 5 to 20 minutes.`
        : snap.fetched
          ? 'No aircraft snapshot yet. It appears after the first collector run.'
          : 'Loading aircraft data…';

    // table
    const body = $('#ac-rows');
    body.replaceChildren(
      ...all.map((c) => {
        const a = c.a;
        const note = EMERGENCY[a.squawk] ? `Squawk ${a.squawk}, ${EMERGENCY[a.squawk]}` : ROLES[a.type] || a.desc || '';
        return h('tr', { class: `row-${c.cls}${selected === a.hex ? ' is-sel' : ''}`, tabindex: 0, onclick: () => select(a.hex), onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), select(a.hex)) },
          h('td', {}, h('span', { class: `dot dot-${c.cls}`, title: CLASS_LABEL[c.cls] }), a.call || h('span', { class: 'dim' }, 'no callsign'), h('small', {}, a.reg || a.hex.toUpperCase())),
          h('td', {}, a.type || h('span', { class: 'dim' }, '?'), note ? h('small', {}, note) : null),
          h('td', { class: 'n' }, a.ground ? 'ground' : a.alt != null ? num(a.alt) : '?'),
          h('td', { class: 'n' }, a.gs != null ? num(a.gs) : '?'),
          h('td', {}, a.old ? h('span', { class: 'chip' }, `${Math.max(1, Math.round((Date.now() - a.at) / 60000))} min ago`) : null, c.over ? h('span', { class: 'chip chip-over' }, 'over Cuba') : null, ' ', where(a)),
        );
      }),
    );
    $('#ac-empty').hidden = all.length > 0;
    $('#ac-empty').textContent = isLive || hasSnap ? 'No aircraft are reporting a position in the watch area right now.' : 'Waiting for aircraft data.';

    // detail card
    const card = $('#ac-card');
    const c = selected && craft.get(selected);
    card.hidden = !c;
    if (c) {
      const a = c.a;
      card.replaceChildren(
        h('button', { class: 'x', type: 'button', 'aria-label': 'Close aircraft details', onclick: () => select(a.hex) }, '×'),
        h('strong', {}, a.call || 'No callsign'),
        h('span', { class: `chip chip-${c.cls}` }, CLASS_LABEL[c.cls]),
        h('dl', {},
          h('dt', {}, 'Type'), h('dd', {}, [a.type, ROLES[a.type] || a.desc].filter(Boolean).join(' · ') || 'unknown'),
          h('dt', {}, 'Registration'), h('dd', {}, a.reg || 'unknown'),
          h('dt', {}, 'Altitude'), h('dd', {}, a.ground ? 'on the ground' : a.alt != null ? `${num(a.alt)} ft` : 'unknown'),
          h('dt', {}, 'Ground speed'), h('dd', {}, a.gs != null ? `${num(a.gs)} kt` : 'unknown'),
          h('dt', {}, 'Heading'), h('dd', {}, a.track != null ? `${Math.round(a.track)}° ${compass(a.track)}` : 'unknown'),
          h('dt', {}, 'Squawk'), h('dd', {}, a.squawk || 'none'),
          h('dt', {}, 'Position'), h('dd', {}, `${where(a)}${c.over ? ', over Cuba or within 12 nm of its coast' : ''}`),
          h('dt', {}, 'Hex code'), h('dd', {}, a.hex.toUpperCase()),
        ),
        h('p', {}, 'Full track: ', link(`https://globe.adsb.lol/?icao=${a.hex}`, 'adsb.lol'), ' · ', link(`https://globe.adsbexchange.com/?icao=${a.hex}`, 'ADS-B Exchange')),
      );
    }

    onStats({
      ok: isLive || hasSnap,
      stale: !isLive,
      snapMin,
      total: inWatch.length,
      over: counted.filter((c) => c.over).length,
      mil: mil.map((c) => ({ call: c.a.call || c.a.hex.toUpperCase(), type: c.a.type, over: c.over })),
      cuban: counted.filter((c) => c.cls === 'cuban').length,
      emergency: counted.filter((c) => c.cls === 'emergency').length,
    });
  }

  async function tick() {
    clearTimeout(timer);
    if (document.hidden) return;
    const now = Date.now();
    if (now - snap.fetched > 55000) {
      snap.fetched = now;
      try {
        const j = await getJson(`data/planes.json?t=${now}`);
        if (j.generatedAt) {
          snap.at = Date.parse(j.generatedAt);
          snap.list = (j.ac || []).filter((a) => a.lat != null).map((a) => fromReadsb(a, snap.at));
          for (const a of snap.list) snap.meta.set(a.hex, a);
        }
      } catch {
        /* no snapshot yet */
      }
    }
    if (LIVE && now >= live.next) {
      try {
        live.list = await LIVE.fetch();
        live.at = Date.now();
        live.error = '';
        live.fails = 0;
        live.next = now + LIVE.interval * 1000 - 2000;
      } catch (e) {
        if (e.message === 'starting') {
          live.error = 'starting';
          live.next = now + 18000;
          merge();
          timer = setTimeout(tick, 20000);
          return;
        }
        live.fails++;
        live.error = e.name === 'TimeoutError' ? `${LIVE.name} timed out` : /429/.test(e.message) ? `${LIVE.name} daily allowance for your network is used up` : `${LIVE.name}: ${e.message === 'Failed to fetch' ? 'blocked or offline' : e.message}`;
        live.next = now + Math.min(600, LIVE.interval * 2 ** live.fails) * 1000; // back off, up to 10 minutes
      }
    }
    merge();
    timer = setTimeout(tick, 20000);
  }

  // Between refreshes, move each live airborne marker along its heading so the picture does not freeze.
  setInterval(() => {
    if (document.hidden) return;
    const now = Date.now();
    for (const c of craft.values()) {
      const a = c.a;
      const dt = (now - a.at) / 1000;
      if (a.old || a.ground || a.track == null || !a.gs || a.gs < 40 || dt > 150 || dt < 0) continue;
      if (!liveOk()) continue;
      c.marker.setLatLng(project(a.lat, a.lon, a.track, a.gs, dt));
    }
  }, 1000);

  document.addEventListener('visibilitychange', () => !document.hidden && tick());
  tick();

  return {
    setQuakes(items) {
      quakeLayer.clearLayers();
      for (const q of items || []) {
        L.circleMarker([q.lat, q.lon], { radius: 3 + Math.max(0, q.mag - 2.5) * 3, className: 'quake', weight: 1.2 })
          .bindTooltip(escapeHtml(`Earthquake, magnitude ${q.mag}. ${q.place}`))
          .addTo(quakeLayer);
      }
    },
  };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
