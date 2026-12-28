// Live aircraft map. Reads public ADS-B (Automatic Dependent Surveillance-Broadcast) data,
// the position signal that aircraft transmit, from community receiver networks.
/* global L */
import { $, h, getJson, distNm, bearing, compass, project, pointInRing, num, link } from './util.js';
import { PHONE } from './phone.js';
import { PLANE_RELAY } from './config.js';
import { ROLES } from './aircraft.js';
import { flightName } from './watch.js';
import { SITES, SITE_KINDS, SITE_SOURCE } from './sites.js';
import { tr, trf, trv } from './i18n.js';

const WATCH = { s: 18.5, n: 25.2, w: -86.5, e: -73 }; // box drawn on the map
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
  { n: 'Guantánamo Bay', lat: 19.906, lon: -75.207 },
  { n: 'Key West', lat: 24.556, lon: -81.76 },
  { n: 'Miami', lat: 25.79, lon: -80.29, show: 1 },
  { n: 'Nassau', lat: 25.04, lon: -77.47, show: 1 },
  { n: 'Cancún', lat: 21.04, lon: -86.87, show: 1 },
  { n: 'Grand Cayman', lat: 19.29, lon: -81.36, show: 1 },
  { n: 'Montego Bay', lat: 18.5, lon: -77.91, show: 1 },
  { n: 'Great Inagua', lat: 20.975, lon: -73.667 },
  { n: 'Port-au-Prince', lat: 18.58, lon: -72.29, show: 1 },
];

// Where a ship is drawn when a report names a place. at: the place. sea: the compass direction of open
// water from it. off: how far out to draw a ship reported simply "off" that place, in nautical miles.
const SEA = {
  Havana: { at: [23.14, -82.36], sea: 0, off: 12 }, Mariel: { at: [23.0, -82.76], sea: 0, off: 12 }, Matanzas: { at: [23.06, -81.57], sea: 0, off: 12 },
  Varadero: { at: [23.2, -81.25], sea: 0, off: 12 }, Cienfuegos: { at: [22.04, -80.45], sea: 180, off: 15 }, 'Santiago de Cuba': { at: [19.96, -75.87], sea: 180, off: 12 },
  'Guantánamo Bay': { at: [19.9, -75.15], sea: 180, off: 12 }, 'Holguín': { at: [21.1, -76.13], sea: 0, off: 15 }, 'Isla de la Juventud': { at: [21.45, -82.85], sea: 180, off: 15 },
  'Pinar del Río': { at: [22.9, -83.7], sea: 0, off: 15 }, 'Key West': { at: [24.55, -81.8], sea: 180, off: 10 }, Miami: { at: [25.76, -80.13], sea: 90, off: 10 },
  'Florida Straits': { at: [23.9, -81.6], sea: 0, off: 0 }, 'Windward Passage': { at: [20.0, -73.9], sea: 0, off: 0 }, 'Yucatán Channel': { at: [21.8, -85.6], sea: 0, off: 0 },
  'Cayman Islands': { at: [19.3, -81.3], sea: 0, off: 10 }, Jamaica: { at: [18.5, -77.3], sea: 0, off: 15 }, Bahamas: { at: [24.0, -77.6], sea: 225, off: 20 },
};
// When a report names only a side of the island, the ship is drawn as a zone along that whole coast.
const COAST = {
  'north coast of Cuba': { label: [23.55, -80.9], zone: [[23.35, -84.4], [23.75, -82.4], [23.8, -80.8], [23.2, -79.2], [22.7, -77.6], [21.8, -76.0], [21.2, -74.9], [20.75, -74.9], [21.3, -76.0], [22.2, -77.6], [22.75, -79.2], [23.3, -80.8], [23.25, -82.4], [22.95, -84.4]], words: /north(ern)? (coast|cays|shore)|costa norte|norte de cuba|north of cuba|old bahama channel|nicholas channel|cayo (guillermo|coco|santa mar[ií]a|romano)|covarrubias|puerto padre|gibara|nuevitas|caibari[eé]n/i },
  'south coast of Cuba': { label: [20.9, -79.6], zone: [[21.7, -84.6], [21.9, -82.0], [21.6, -80.4], [21.2, -78.6], [20.4, -77.4], [19.75, -76.4], [19.75, -74.8], [19.35, -74.8], [19.3, -76.4], [19.9, -77.6], [20.7, -78.8], [21.1, -80.6], [21.4, -82.0], [21.2, -84.6]], words: /south(ern)? (coast|cays|shore)|costa sur|sur de cuba|south of cuba|gulf of batabano|golfo de batabanó|cayo largo|jardines de la reina|manzanillo|trinidad, cuba/i },
};
const BEARINGS = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };
const EMERGENCY = { 7500: tr('hijack code'), 7600: tr('radio failure code'), 7700: tr('general emergency code') };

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
  name: tr('the relay (adsb.fi data)'),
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

const CLASS_LABEL = { emergency: tr('Emergency code'), mil: tr('Military'), cuban: tr('Cuban-registered'), civil: tr('Civil') };
const ORDER = { emergency: 0, mil: 1, cuban: 2, civil: 3 };

// ---------- map ----------

const PLANE_PATH = 'M12 1.5 13.6 9 21.5 13.2V15.1L13.6 13 13.1 19 15.7 20.9V22.3L12 21.3 8.3 22.3V20.9L10.9 19 10.4 13 2.5 15.1V13.2L10.4 9Z';

export function initPlanes({ onStats }) {
  // On a phone the map is a box inside its own section, so that a finger can reach it and still scroll
  // the page above and below it. Everywhere else it is the background of the whole page.
  const place = () => (PHONE.matches ? $('#map-slot').append($('#map')) : document.body.prepend($('#map')));
  place();
  const map = L.map('map', {
    zoomSnap: 0.25, minZoom: 4.5, maxZoom: 11, zoomControl: false, attributionControl: true, scrollWheelZoom: false,
    maxBounds: [[11, -98], [34, -62]], maxBoundsViscosity: 0.8,
  });
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution(tr('Coastlines: Natural Earth'));
  L.control.zoom({ position: 'bottomleft', zoomInTitle: tr('Zoom in'), zoomOutTitle: tr('Zoom out') }).addTo(map);
  // The map fills the screen behind the page. On wide screens the list panel covers its right side,
  // so Cuba is framed in what is left. On a phone nothing covers it.
  const frame = () =>
    PHONE.matches
      ? map.fitBounds([[19.2, -85], [25.9, -74]], { padding: [2, 2] })
      : map.fitBounds([[19.2, -85.4], [24.8, -73.6]], { paddingTopLeft: [20, 110], paddingBottomRight: [innerWidth > 1000 ? 500 : 20, 30] });
  frame();
  // Turning a phone or resizing the window can cross from one layout to the other.
  PHONE.addEventListener('change', () => {
    place();
    map.invalidateSize({ animate: false });
    frame();
  });
  // On a phone the lists sit below the map, so choosing something in them scrolls back up to it.
  const showMap = () => PHONE.matches && $('#map-slot').scrollIntoView({ block: 'start' });
  // The wheel scrolls the page, so it does not zoom the map by itself. A trackpad pinch, or the wheel
  // with Ctrl or Command held, zooms around the pointer.
  map.getContainer().addEventListener('wheel', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const step = -e.deltaY / (Math.abs(e.deltaY) < 40 ? 50 : 240);
    map.setZoomAround(map.mouseEventToContainerPoint(e), map.getZoom() + step, { animate: false });
  }, { passive: false });

  let cubaRings = [];
  let cubaVerts = [];
  let coastRead = false; // true once the coastline has loaded or failed
  // The coastline is a fixed file, so the browser may keep it for as long as the host says.
  getJson('data/basemap.json', { timeout: 30000, cache: 'default' })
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
      coastRead = true;
      for (const c of craft.values()) measure(c); // aircraft that arrived before the coastline
      render();
    })
    .catch(() => {
      coastRead = true;
      render();
      $('#map-status').append(tr(' Base map failed to load.'));
    });

  // A latitude and longitude grid and range rings around Havana, for judging distance.
  const HAVANA = [23.113, -82.366];
  for (let lat = 12; lat <= 34; lat += 2) L.polyline([[lat, -98], [lat, -62]], { className: 'graticule', interactive: false }).addTo(map);
  for (let lon = -98; lon <= -62; lon += 2) L.polyline([[11, lon], [34, lon]], { className: 'graticule', interactive: false }).addTo(map);
  for (const nm of [100, 200, 300]) {
    L.circle(HAVANA, { radius: nm * 1852, className: 'ring-nm', interactive: false }).addTo(map);
    // The unit is written out on the first ring, so "nm" on the others needs no legend.
    L.marker([HAVANA[0] + nm / 60, HAVANA[1]], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'ringlabel', html: `<span>${nm === 100 ? tr('100 nautical miles (nm)') : trf('nm', `${nm} nm`, nm)}</span>`, iconSize: [0, 0] }) }).addTo(map);
  }
  L.rectangle([[WATCH.s, WATCH.w], [WATCH.n, WATCH.e]], { className: 'watchbox', interactive: false }).addTo(map);

  for (const p of PLACES.filter((p) => p.show)) {
    L.marker([p.lat, p.lon], {
      interactive: false, keyboard: false,
      icon: L.divIcon({ className: 'place', html: `<i></i><span>${escapeHtml(trv(p.n))}</span>`, iconSize: [0, 0] }),
    }).addTo(map);
  }

  // Fixed sites: bases, airfields, ports, listening stations, fuel and power. Names show for the
  // US bases always and for the rest once the map is zoomed in, so the island view stays readable.
  const siteLayer = L.layerGroup().addTo(map);
  const siteMarkers = SITES.map((x) => {
    if (x.area) L.circle([x.lat, x.lon], { radius: x.area * 1000, className: 'site-area', interactive: false }).addTo(siteLayer);
    return L.marker([x.lat, x.lon], {
      keyboard: false, zIndexOffset: 200,
      icon: L.divIcon({ className: `site site-${x.kind}${x.label ? ' site-named' : ''}${x.left ? ' site-left' : ''}`, html: `<i></i><span>${escapeHtml(trv(x.n))}</span>`, iconSize: [14, 14], iconAnchor: [7, 7] }),
    })
      .bindTooltip(`<b>${escapeHtml(trv(x.n))}</b> · ${escapeHtml(tr(SITE_KINDS[x.kind]))}<br>${escapeHtml(tr(x.note))}<br><i>${escapeHtml(trf('positionFrom', `Position: ${SITE_SOURCE[x.src]}.`, tr(SITE_SOURCE[x.src])))}</i>`, { direction: 'top', offset: [0, -8] })
      .addTo(siteLayer);
  });
  // One description at a time, and a tap on the open map closes it: touch screens have no "mouse left".
  const closeNotes = () => siteMarkers.forEach((m) => m.closeTooltip());
  map.on('click', closeNotes);
  const unplacedBox = h('div', { class: 'unplaced', hidden: true });
  // On a phone the map is a small box with the zoom buttons at the bottom left, so the note goes to the top.
  const corner = L.control({ position: PHONE.matches ? 'topleft' : 'bottomleft' });
  corner.onAdd = () => unplacedBox;
  corner.addTo(map);
  const zoomClass = () => map.getContainer().classList.toggle('zoomed', map.getZoom() >= 7.5);
  map.on('zoomend', zoomClass);
  zoomClass();

  const shipLayer = L.layerGroup().addTo(map);
  const strikeLayer = L.layerGroup().addTo(map);
  const trailLayer = L.layerGroup().addTo(map);
  const acLayer = L.layerGroup().addTo(map);

  const craft = new Map(); // hex -> { a, cls, marker, look, tip, trail, line, over, coast, row, rowSig }
  // Which kinds of thing are on the map, by the names the legend entries carry in data-kind.
  const onMap = { emergency: false, mil: false, cuban: false, civil: false, watch: false, ship: false, strike: false };
  const showLegend = () => { for (const li of document.querySelectorAll('#map-legend li')) li.hidden = !onMap[li.dataset.kind]; };
  let selected = null;
  let watched = new Set(); // callsigns of US airline flights going to or from Cuba
  let timer = null;
  const live = { list: null, at: 0, error: '', fails: 0, next: 0 };
  const snap = { list: null, at: 0, fetched: 0, due: Infinity, meta: new Map() }; // due: when the collector last ran, as far as known
  const liveOk = () => !!live.list && Date.now() - live.at < 150000;
  const snapOk = () => !!snap.list && Date.now() - snap.at < 45 * 60000;

  function overCuba(lat, lon) {
    if (!cubaRings.length || lat < 19.5 || lat > 23.6 || lon < -85.3 || lon > -73.8) return false;
    if (cubaRings.some((r) => pointInRing(lat, lon, r))) return true;
    for (let i = 0; i < cubaVerts.length; i += 2) if (distNm(lat, lon, cubaVerts[i][1], cubaVerts[i][0]) < TERRITORIAL_NM) return true;
    return false;
  }

  // Nautical miles to the nearest point of the Cuban coast. 0 when over the island.
  function coastNm(lat, lon) {
    if (!cubaVerts.length) return null;
    if (cubaRings.some((r) => pointInRing(lat, lon, r))) return 0;
    let best = Infinity;
    for (let i = 0; i < cubaVerts.length; i += 2) best = Math.min(best, distNm(lat, lon, cubaVerts[i][1], cubaVerts[i][0]));
    return Math.round(best);
  }

  function measure(c) {
    c.over = overCuba(c.a.lat, c.a.lon);
    c.coast = c.cls === 'mil' ? coastNm(c.a.lat, c.a.lon) : null;
  }

  function where(a) {
    let best = null;
    for (const p of PLACES) {
      const d = distNm(a.lat, a.lon, p.lat, p.lon);
      if (!best || d < best.d) best = { p, d };
    }
    if (best.d < 6) return trf('overPlace', `over ${best.p.n}`, trv(best.p.n));
    return trf('nmFromPlace', `${Math.round(best.d)} nm ${compass(bearing(best.p.lat, best.p.lon, a.lat, a.lon))} of ${best.p.n}`, Math.round(best.d), compass(bearing(best.p.lat, best.p.lon, a.lat, a.lon)), trv(best.p.n));
  }

  // Gives the marker its icon, unless it already looks right: Leaflet rebuilds an icon each time it is set.
  function setIcon(c) {
    const a = c.a;
    const glyph =
      a.track == null
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5"/></svg>'
        : `<svg viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${Math.round(a.track)}deg)"><path d="${PLANE_PATH}"/></svg>`;
    const eye = watched.has(a.call);
    // A military aircraft with no callsign is labelled by what it is, "KC-135 tanker", not by its serial number.
    const role = c.cls === 'mil' && ROLES[a.type] ? trf('role', ROLES[a.type].replace(', ', ' '), ROLES[a.type]) : '';
    // A US airline flight to or from Cuba is labelled by airline name, as in the flights section.
    const label = c.cls !== 'civil' || eye || selected === a.hex ? `<span>${escapeHtml((eye ? flightName(a.call) : a.call) || role || a.reg || a.hex.toUpperCase())}</span>` : '';
    const className = `ac ac-${c.cls}${eye ? ' ac-watch' : ''}${selected === a.hex ? ' ac-sel' : ''}${a.old ? ' ac-old' : ''}`;
    const html = glyph + label;
    if (c.look === className + html) return;
    c.look = className + html;
    c.marker.setIcon(L.divIcon({ className, html, iconSize: [22, 22], iconAnchor: [11, 11] }));
  }

  function apply(list) {
    const seen = new Set();
    for (const a of list) {
      if (!a.hex || a.lat == null) continue;
      seen.add(a.hex);
      let c = craft.get(a.hex);
      const cls = classify(a);
      if (!c) {
        c = { a, cls, trail: [], marker: null, line: null, over: false, coast: null };
        craft.set(a.hex, c);
        c.marker = L.marker([a.lat, a.lon], { keyboard: false, zIndexOffset: cls === 'civil' ? 0 : 500 })
          .on('click', () => {
            select(a.hex);
            if (selected && PHONE.matches) $('#ac-card').scrollIntoView({ block: 'nearest' }); // the details sit under the map
          });
      }
      c.a = a;
      c.cls = cls;
      measure(c);
      const last = c.trail[c.trail.length - 1];
      if (!last || last[0] !== a.lat || last[1] !== a.lon) c.trail.push([a.lat, a.lon]);
      if (c.trail.length > 60) c.trail.shift();
      c.marker.setLatLng([a.lat, a.lon]);
      setIcon(c);
      if (!acLayer.hasLayer(c.marker)) c.marker.addTo(acLayer); // a new one, which now has its icon
      // Leaflet treats tooltip strings as HTML, so outside text is escaped first.
      const tip = escapeHtml(`${a.call || a.hex.toUpperCase()} · ${a.type || tr('type unknown')} · ${a.ground ? tr('on ground') : a.alt != null ? trf('feet', `${num(a.alt)} ft`, num(a.alt)) : tr('altitude unknown')}`);
      if (c.tip == null) c.marker.bindTooltip(tip, { direction: 'top', offset: [0, -10] });
      else if (c.tip !== tip) c.marker.setTooltipContent(tip);
      c.tip = tip;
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
      if (c) setIcon(c);
    }
    render();
    const c = selected && craft.get(selected);
    if (c && !map.getBounds().contains([c.a.lat, c.a.lon])) map.panTo([c.a.lat, c.a.lon]);
  }

  // The same, from the table.
  function pick(hex) {
    select(hex);
    if (selected) showMap();
  }

  // A table row is built again only when something it shows has changed.
  function rowFor(c) {
    const a = c.a;
    const note = EMERGENCY[a.squawk] ? trf('squawkNote', `Squawk ${a.squawk}, ${EMERGENCY[a.squawk]}`, a.squawk, EMERGENCY[a.squawk]) : (ROLES[a.type] && trf('role', ROLES[a.type], ROLES[a.type])) || a.desc || '';
    const cells = {
      sel: selected === a.hex, cls: c.cls, call: a.call, reg: a.reg || a.hex.toUpperCase(), type: a.type, note,
      // Pressure altitude can read a little below zero near sea level. That is the ground, give or take.
      alt: a.ground || (a.alt != null && a.alt <= 0) ? tr('ground') : a.alt != null ? num(a.alt) : '?', gs: a.gs != null ? num(a.gs) : '?',
      age: a.old ? Math.max(1, Math.round((Date.now() - a.at) / 60000)) : 0, over: c.over, where: where(a),
    };
    const sig = JSON.stringify(cells);
    if (c.rowSig === sig) return c.row;
    c.rowSig = sig;
    c.row = h('tr', { class: `row-${c.cls}${cells.sel ? ' is-sel' : ''}`, tabindex: 0, onclick: () => pick(a.hex), onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick(a.hex)) },
      h('td', {}, h('span', { class: `dot dot-${c.cls}`, title: CLASS_LABEL[c.cls] }), a.call || h('span', { class: 'dim' }, tr('no callsign')), h('small', {}, cells.reg)),
      h('td', {}, a.type || h('span', { class: 'dim' }, '?'), note ? h('small', {}, note) : null),
      h('td', { class: 'n' }, cells.alt),
      h('td', { class: 'n' }, cells.gs),
      h('td', {}, cells.age ? h('span', { class: 'chip' }, trf('ago', `${cells.age} min ago`, `${cells.age} min`)) : null, c.over ? h('span', { class: 'chip chip-over' }, tr('over Cuba')) : null, ' ', cells.where),
    );
    return c.row;
  }

  function render() {
    drawTrails();
    const all = [...craft.values()].sort((x, y) => ORDER[x.cls] - ORDER[y.cls] || (x.a.call || 'zz').localeCompare(y.a.call || 'zz'));
    const isLive = liveOk();
    // While live, aircraft known only from the older snapshot are drawn dimmed but not counted.
    const counted = all.filter((c) => !c.a.old);
    const hasSnap = snapOk();
    const snapMin = Math.max(0, Math.round((Date.now() - snap.at) / 60000));

    const status = $('#map-status');
    status.className = `status-line ${isLive ? '' : hasSnap ? 'is-warn' : 'is-bad'}`;
    status.textContent = isLive
      ? tr('Aircraft are live. Ships are placed from news reports, so positions are rough.')
      : hasSnap
        ? LIVE
          ? live.error === 'starting' || !live.error
            ? trf('snapshotLiveSoon', `Aircraft snapshot ${snapMin} min old. Live positions start within a minute or two and continue while this page stays open.`, snapMin)
            : trf('snapshotNoRelay', `Aircraft snapshot ${snapMin} min old. The live relay is not answering (${live.error}).`, snapMin, live.error)
          : trf('snapshotOld', `Aircraft snapshot ${snapMin} min old.`, snapMin)
        : snap.fetched
          ? tr('No aircraft snapshot yet. It appears after the first collector run.')
          : tr('Loading aircraft data…');

    // table
    const showCivil = $('#show-civil')?.checked;
    $('#map').classList.toggle('dim-civil', !showCivil);
    const listed = showCivil ? all : all.filter((c) => c.cls !== 'civil');
    const hiddenCivil = all.length - listed.length;
    const body = $('#ac-rows');
    const rows = listed.map(rowFor);
    // Rows that stay are left where they are, so only what changed is touched.
    const keep = new Set(rows);
    for (const r of [...body.children]) if (!keep.has(r)) r.remove();
    rows.forEach((r, i) => r !== body.children[i] && body.insertBefore(r, body.children[i] || null));
    $('#ac-empty').hidden = listed.length > 0;
    $('#ac-empty').textContent = !(isLive || hasSnap) ? tr('Waiting for aircraft data.') : hiddenCivil ? trf('civilHidden', `No military, Cuban-registered or emergency aircraft visible. ${hiddenCivil} civil aircraft are hidden from this list.`, hiddenCivil) : tr('No aircraft are reporting a position in the watch area right now.');
    const military = all.filter((c) => c.cls === 'mil').length;
    const count = $('#ac-count');
    if (count) count.textContent = all.length ? trf('militaryOther', `${military} military, ${all.length - military} other`, military, all.length - military) : '';
    // The legend names only what is on the map now.
    onMap.emergency = all.some((c) => c.cls === 'emergency');
    onMap.mil = military > 0;
    onMap.cuban = all.some((c) => c.cls === 'cuban');
    onMap.civil = all.some((c) => c.cls === 'civil' && !watched.has(c.a.call));
    onMap.watch = all.some((c) => watched.has(c.a.call));
    showLegend();

    // detail card
    const card = $('#ac-card');
    const c = selected && craft.get(selected);
    card.hidden = !c;
    if (c) {
      const a = c.a;
      card.replaceChildren(
        h('button', { class: 'x', type: 'button', 'aria-label': tr('Close aircraft details'), onclick: () => select(a.hex) }, '×'),
        h('strong', {}, a.call || tr('No callsign')),
        h('span', { class: `chip chip-${c.cls}` }, CLASS_LABEL[c.cls]),
        h('dl', {},
          h('dt', {}, tr('Type')), h('dd', {}, [a.type, (ROLES[a.type] && trf('role', ROLES[a.type], ROLES[a.type])) || a.desc].filter(Boolean).join(' · ') || tr('unknown')),
          h('dt', {}, tr('Registration')), h('dd', {}, a.reg || tr('unknown')),
          h('dt', {}, tr('Altitude')), h('dd', {}, a.ground ? tr('on the ground') : a.alt != null ? trf('feet', `${num(a.alt)} ft`, num(a.alt)) : tr('unknown')),
          h('dt', {}, tr('Ground speed')), h('dd', {}, a.gs != null ? trf('knots', `${num(a.gs)} knots`, num(a.gs)) : tr('unknown')),
          h('dt', {}, tr('Heading')), h('dd', {}, a.track != null ? `${Math.round(a.track)}° ${compass(a.track)}` : tr('unknown')),
          h('dt', {}, tr('Squawk')), h('dd', {}, a.squawk || tr('none')),
          h('dt', {}, tr('Position')), h('dd', {}, `${where(a)}${c.over ? tr(', over Cuba or within 12 nautical miles of its coast') : ''}`),
          h('dt', {}, tr('Hex code')), h('dd', {}, a.hex.toUpperCase()),
        ),
        h('p', {}, tr('Full track: '), link(`https://globe.adsb.lol/?icao=${a.hex}`, 'adsb.lol'), ' · ', link(`https://globe.adsbexchange.com/?icao=${a.hex}`, 'ADS-B Exchange')),
      );
    }

    // Until the coastline is in, nothing can be placed over Cuba, and the rules would take that for an empty sky.
    if (!coastRead) return;
    // What the indicator rules read: every counted aircraft, with distance to the coast for military ones.
    onStats({
      ok: isLive || hasSnap,
      list: counted.map((c) => ({ cls: c.cls === 'mil' ? 'mil' : 'civil', type: c.a.type, call: c.a.call || c.a.hex.toUpperCase(), over: c.over, lat: c.a.lat, lon: c.a.lon, coastNm: c.coast })),
    });
  }

  async function tick() {
    clearTimeout(timer);
    if (document.hidden) return;
    const now = Date.now();
    // The snapshot is read again only when the collector has run since the one in hand.
    if (now - snap.fetched > 55000 && snap.at < snap.due) {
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
        live.error = e.name === 'TimeoutError' ? trf('relayTimedOut', `${LIVE.name} timed out`, LIVE.name) : /429/.test(e.message) ? trf('relayAllowance', `${LIVE.name} daily allowance for your network is used up`, LIVE.name) : `${LIVE.name}: ${e.message === 'Failed to fetch' ? tr('blocked or offline') : e.message}`;
        live.next = now + Math.min(600, LIVE.interval * 2 ** live.fails) * 1000; // back off, up to 10 minutes
      }
    }
    merge();
    timer = setTimeout(tick, 20000);
  }

  // Between refreshes, move each live airborne marker along its heading so the picture does not freeze.
  setInterval(() => {
    if (document.hidden || !document.body.classList.contains('map-live')) return; // no moving parts behind the glass
    if (!liveOk()) return;
    const now = Date.now();
    for (const c of craft.values()) {
      const a = c.a;
      const dt = (now - a.at) / 1000;
      if (a.old || a.ground || a.track == null || !a.gs || a.gs < 40 || dt > 150 || dt < 0) continue;
      c.marker.setLatLng(project(a.lat, a.lon, a.track, a.gs, dt));
    }
  }, 1000);

  $('#show-civil')?.addEventListener('change', render);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    snap.due = Infinity; // the collector has probably run in the meantime, so look at once
    tick();
  });
  tick();

  return {
    // Told when the collector last ran, so that tick() knows whether a newer snapshot exists.
    expectSnapshot(at) {
      snap.due = Date.parse(at);
    },
    // US airline flights to or from Cuba keep their callsign on the map and are not dimmed.
    setWatched(calls) {
      watched = new Set(calls);
      for (const c of craft.values()) if (c.marker) setIcon(c);
    },
    // Show or hide the fixed sites.
    showSites(on) {
      if (on) siteLayer.addTo(map);
      else siteLayer.remove();
    },
    // Move the map to one site and open its description.
    focusSite(i) {
      const x = SITES[i];
      if (!x) return;
      siteLayer.addTo(map);
      const zoom = Math.max(map.getZoom(), 8.5);
      // The description opens above the site, so in the small map on a phone the site goes below the middle.
      const up = PHONE.matches ? map.getSize().y * 0.25 : 0;
      map.setView(map.unproject(map.project([x.lat, x.lon], zoom).subtract([0, up]), zoom), zoom, { animate: true });
      closeNotes();
      siteMarkers[i].openTooltip();
      showMap();
    },
    // Reported strikes. Each is drawn at the town its report names, not at the exact spot.
    setStrikes(list) {
      strikeLayer.clearLayers();
      const placed = (list || []).filter((k) => k.pos);
      for (const k of placed) {
        const what = k.targets.length ? k.targets.join(', ') : tr('strike reported');
        L.marker(k.pos, { keyboard: false, zIndexOffset: 900, icon: L.divIcon({ className: 'strike', html: `<i></i><span>${escapeHtml(what)}</span>`, iconSize: [18, 18], iconAnchor: [9, 9] }) })
          .bindTooltip(`<b>${escapeHtml(tr('Reported US strike'))} · ${escapeHtml(trv(k.place))}</b><br>${escapeHtml(what)}<br>${escapeHtml(k.by)}: "${escapeHtml(k.quote)}"<br><i>${escapeHtml(tr('Drawn at the town named, not the exact spot.'))}</i>`, { direction: 'top', offset: [0, -10] })
          .addTo(strikeLayer);
      }
      onMap.strike = placed.length > 0;
      showLegend();
    },
    // Ships are not tracked. Each is drawn where a report's own words put it, inside a circle that
    // shows how loose that is. Reports that name no place are listed but not drawn.
    setShips(list) {
      shipLayer.clearLayers();
      const out = [];
      const unplaced = [];
      for (const s of list || []) {
        if (s.nodraw) {
          out.push({ ...s, placed: false, loose: null, area: '' });
          continue;
        }
        const ref = s.near && SEA[s.near];
        // A side of the island, named by the report or plain in its words.
        const said = (s.reports || [s]).map((r) => r.quote || '').join(' ');
        const coastKey = COAST[s.near] ? s.near : !ref ? Object.keys(COAST).find((k) => COAST[k].words.test(said)) : null;
        let pos = null;
        let loose = 30;
        let area = '';
        if (coastKey) {
          const c = COAST[coastKey];
          L.polygon(c.zone, { className: 'ship-zone', interactive: false }).addTo(shipLayer);
          // Several ships on one coast are stacked so their names do not sit on top of each other.
          const n = out.filter((o) => o.area === coastKey).length;
          pos = [c.label[0] + n * 0.32, c.label[1] + n * 0.5];
          area = coastKey;
          loose = null;
        } else if (ref) {
          const deg = BEARINGS[s.bearing];
          if (s.distance_nm != null && deg != null) {
            pos = project(ref.at[0], ref.at[1], deg, s.distance_nm, 3600);
            loose = Math.max(8, Math.round(s.distance_nm * 0.3));
          } else if (s.distance_nm != null) {
            pos = project(ref.at[0], ref.at[1], ref.sea, s.distance_nm, 3600);
            loose = Math.max(12, s.distance_nm);
          } else {
            pos = project(ref.at[0], ref.at[1], ref.sea, ref.off, 3600);
          }
          L.circle(pos, { radius: loose * 1852, className: 'ship-zone', interactive: false }).addTo(shipLayer);
        }
        if (pos) {
          const where = area ? `somewhere along the ${area.replace(' of Cuba', '')}` : `within about ${loose} nautical miles`;
          L.marker(pos, { keyboard: false, zIndexOffset: 800, icon: L.divIcon({ className: 'ship', html: `<i></i><span>${escapeHtml(trf('shipName', s.name, s.name))}</span>`, iconSize: [14, 14], iconAnchor: [7, 7] }) })
            .bindTooltip(escapeHtml(trf('shipTip', `${s.name}. ${s.reports?.length > 1 ? `${s.reports.length} reports. Most precise: ` : 'Reported: '}"${s.quote}". Not tracked: drawn ${where}.`, trf('shipName', s.name, s.name), s.reports?.length || 1, s.quote, area, loose)), { direction: 'top', offset: [0, -8] })
            .addTo(shipLayer);
        }
        if (!pos) unplaced.push(trf('shipName', s.name, s.name));
        out.push({ ...s, placed: !!pos, loose, area });
      }
      // A named ship that no report puts anywhere in particular still belongs on the map. It is
      // listed in a corner instead of being drawn at a spot nobody reported.
      onMap.ship = out.some((s) => s.placed) || unplaced.length > 0;
      showLegend();
      unplacedBox.hidden = !unplaced.length;
      unplacedBox.replaceChildren(h('b', {}, tr('Off Cuba, place not given: ')), unplaced.slice(0, 3).join(', '), unplaced.length > 3 ? trf('andMore', ` and ${unplaced.length - 3} more`, unplaced.length - 3) : '');
      return out;
    },
  };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
