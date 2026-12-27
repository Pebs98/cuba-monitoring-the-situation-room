// Small shared helpers. No framework.
import { tr, trf, LOCALE } from './i18n.js';

export const $ = (sel, root = document) => root.querySelector(sel);

// h('a', {href, class}, 'text', childNode). Text always goes in as text, never as HTML.
export function h(tag, attrs = {}, ...kids) {
  const svg = attrs && attrs.ns === 'svg';
  const node = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false || k === 'ns') continue;
    if (k === 'class') node.setAttribute('class', v);
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

// Replaces what an element holds only when the new content differs. Lists that are worked out again on
// every update then cause no repaint, and keep keyboard focus and selected text, while nothing changed.
// Not for content with event listeners: two nodes that differ only in those count as the same.
export function refill(el, ...content) {
  const next = el.cloneNode(false);
  next.append(...content);
  if (!next.isEqualNode(el)) el.replaceChildren(...next.childNodes);
}

const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '#');

export function link(href, text, cls) {
  return h('a', { href: safeUrl(href), target: '_blank', rel: 'noopener noreferrer', class: cls }, text);
}

export async function getJson(url, { timeout = 15000, cache = 'no-store' } = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout), cache });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// "now", "4 min", "3 h", "2 d"
export function ago(ts, now = Date.now()) {
  const s = Math.max(0, (now - new Date(ts).getTime()) / 1000);
  if (s < 45) return tr('now');
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} d`;
}

// "just now", "4 min ago"
export function since(ts) {
  const age = ago(ts);
  return age === tr('now') ? tr('just now') : trf('ago', `${age} ago`, age);
}

const havana = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
export const havanaTime = (ts) => trf('havanaTime', `${havana.format(new Date(ts))} Havana time`, havana.format(new Date(ts)));

const R_NM = 3440.065; // Earth radius in nautical miles
const rad = (d) => (d * Math.PI) / 180;

export function distNm(lat1, lon1, lat2, lon2) {
  const x = rad(lon2 - lon1) * Math.cos(rad((lat1 + lat2) / 2));
  const y = rad(lat2 - lat1);
  return Math.sqrt(x * x + y * y) * R_NM;
}

export function bearing(lat1, lon1, lat2, lon2) {
  const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function compass(deg) {
  const point = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
  return trf('compass', point, point);
}

// Move a point along a heading: speed in knots, time in seconds.
export function project(lat, lon, trackDeg, gsKt, seconds) {
  const d = (gsKt * seconds) / 3600; // nautical miles
  const dLat = (d * Math.cos(rad(trackDeg))) / 60;
  const dLon = (d * Math.sin(rad(trackDeg))) / (60 * Math.cos(rad(lat)));
  return [lat + dLat, lon + dLon];
}

export function pointInRing(lat, lon, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const numberFormats = []; // by digits after the point
export function num(n, digits = 0) {
  if (n == null || Number.isNaN(n)) return tr('n/a');
  numberFormats[digits] ||= new Intl.NumberFormat('en-US', { maximumFractionDigits: digits });
  return numberFormats[digits].format(Number(n));
}
