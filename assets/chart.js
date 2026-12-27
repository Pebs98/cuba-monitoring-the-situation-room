// One-series line chart in plain SVG: hairline grid, 2px line, light area wash,
// ringed end dot with its value, and a crosshair tooltip.
import { h } from './util.js';
import { LOCALE, tr, trf } from './i18n.js';

const day = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', day: 'numeric', month: 'short' });
const stamp = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const hour = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', hour: '2-digit', minute: '2-digit', hour12: false });
// Months are labelled by name alone: "Jul 26" reads as a day. A span of a year or more adds the full year.
const month = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', month: 'short' });
const monthYear = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Havana', month: 'short', year: 'numeric' });

function niceTicks(min, max, count = 3) {
  const span = max - min || 1;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) || step0;
  const ticks = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

// marks: [{ t, n, title }] draws a numbered marker at each time. A click or tap on one calls onMark with it.
export function lineChart(box, points, { fmt = (v) => String(v), zero = false, label = '', height = 150, marks = [], onMark = null, span = 'days' } = {}) {
  const draw = () => {
    const W = Math.max(240, box.clientWidth);
    const H = height;
    const m = { t: 10, r: 56, b: 20, l: 46 };
    if (!points || points.length < 2) {
      box.replaceChildren(h('p', { class: 'empty' }, tr('No data yet.')));
      return;
    }
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const x0 = xs[0];
    const x1 = xs[xs.length - 1];
    let lo = zero ? 0 : Math.min(...ys);
    let hi = Math.max(...ys);
    const pad = (hi - lo || 1) * 0.12;
    hi += pad;
    if (!zero) lo = Math.max(0, lo - pad);
    const ticks = niceTicks(lo, hi);
    const X = (t) => m.l + ((t - x0) / (x1 - x0)) * (W - m.l - m.r);
    const Y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
    const path = points.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('');
    const last = points[points.length - 1];

    const S = (tag, attrs, ...kids) => h(tag, { ns: 'svg', ...attrs }, ...kids);
    const svg = S('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': trf('chartSummary', `${label}. Latest ${fmt(last[1])}, low ${fmt(Math.min(...ys))}, high ${fmt(Math.max(...ys))}.`, label, fmt(last[1]), fmt(Math.min(...ys)), fmt(Math.max(...ys))) });

    for (const t of ticks) {
      svg.append(S('line', { class: 'grid', x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }));
      svg.append(S('text', { class: 'tick', x: m.l - 6, y: Y(t) + 3.5, 'text-anchor': 'end' }, fmt(t)));
    }
    // x labels: one per day at Havana midnight, or every few hours when the span is a single day
    const seenDays = new Set();
    let lastX = -99;
    for (const [t] of points) {
      const d = span === 'hours' ? hour.format(new Date(t)).slice(0, 2) : span === 'months' ? (x1 - x0 > 330 * 864e5 ? monthYear : month).format(new Date(t)) : day.format(new Date(t));
      if (seenDays.has(d)) continue;
      seenDays.add(d);
      const x = X(t);
      if (seenDays.size > 1 && x - lastX > (span === 'hours' ? 44 : 52) && x < W - m.r - 20) {
        svg.append(S('text', { class: 'tick', x, y: H - 5, 'text-anchor': 'middle' }, span === 'hours' ? `${d}:00` : d));
        lastX = x;
      }
    }
    // Events close together in time keep their true line, and their numbers sit side by side.
    let lastDot = -99;
    const later = []; // drawn after the line, so the numbers stay on top and take the tap
    for (const mk of marks) {
      if (mk.t < x0 || mk.t > x1) continue;
      const mx = X(mk.t);
      const dx = Math.max(mx, lastDot + 16);
      lastDot = dx;
      svg.append(S('path', { class: 'mark', d: `M${mx.toFixed(1)} ${H - m.b}V${m.t + 20}L${dx.toFixed(1)} ${m.t + 13}` }));
      // The number is a button: it names the event, and the larger clear circle gives a finger room.
      const hit = S('g', { class: 'markhit', role: 'button', tabindex: 0, 'aria-label': trf('eventN', `Event ${mk.n}: ${mk.title || ''}`, mk.n, mk.title || '') },
        S('title', {}, mk.title || ''),
        S('circle', { cx: dx, cy: m.t + 6, r: 13, fill: 'transparent' }),
        S('circle', { class: 'markdot', cx: dx, cy: m.t + 6, r: 7 }),
        S('text', { class: 'marknum', x: dx, y: m.t + 9.5, 'text-anchor': 'middle' }, String(mk.n)),
      );
      if (onMark) {
        hit.addEventListener('click', () => onMark(mk));
        hit.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onMark(mk)));
      }
      later.push(hit);
    }
    svg.append(S('path', { class: 'area', d: `${path}L${X(x1).toFixed(1)} ${Y(lo)}L${X(x0).toFixed(1)} ${Y(lo)}Z` }));
    svg.append(S('path', { class: 'line', d: path }));
    svg.append(S('circle', { class: 'end', cx: X(last[0]), cy: Y(last[1]), r: 4.5 }));
    svg.append(S('text', { class: 'endlabel', x: X(last[0]) + 9, y: Y(last[1]) + 4 }, fmt(last[1])));

    const cross = S('line', { class: 'cross', y1: m.t, y2: H - m.b, visibility: 'hidden' });
    const dot = S('circle', { class: 'end', r: 4.5, visibility: 'hidden' });
    svg.append(cross, dot, ...later);
    const tip = h('div', { class: 'tip', hidden: true });
    let hide = 0;
    const move = (e) => {
      clearTimeout(hide);
      const r = svg.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * W;
      const t = x0 + ((px - m.l) / (W - m.l - m.r)) * (x1 - x0);
      let best = points[0];
      for (const p of points) if (Math.abs(p[0] - t) < Math.abs(best[0] - t)) best = p;
      const cx = X(best[0]);
      cross.setAttribute('x1', cx);
      cross.setAttribute('x2', cx);
      cross.setAttribute('visibility', 'visible');
      dot.setAttribute('cx', cx);
      dot.setAttribute('cy', Y(best[1]));
      dot.setAttribute('visibility', 'visible');
      tip.hidden = false;
      tip.replaceChildren(h('b', {}, fmt(best[1])), h('span', {}, trf('havanaTime', `${stamp.format(new Date(best[0]))} Havana time`, stamp.format(new Date(best[0])))));
      const half = tip.offsetWidth / 2; // keep the whole label inside the chart
      tip.style.left = `${Math.min(Math.max(cx, half), W - half)}px`;
    };
    const leave = () => {
      cross.setAttribute('visibility', 'hidden');
      dot.setAttribute('visibility', 'hidden');
      tip.hidden = true;
    };
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerdown', move);
    // Lifting a finger counts as leaving, so after a touch the reading stays up for a moment.
    // A swipe that turns into page scrolling cancels the touch and clears it at once.
    svg.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'touch') leave();
      else hide = setTimeout(leave, 3000);
    });
    svg.addEventListener('pointercancel', leave);
    box.replaceChildren(svg, tip);
  };
  draw();
  if (!box._ro) {
    let w = box.clientWidth;
    box._ro = new ResizeObserver(() => {
      if (box.clientWidth !== w) { w = box.clientWidth; box._draw && box._draw(); }
    });
    box._ro.observe(box);
  }
  box._draw = draw;
}

// Small trend line with no axes, for a list row. points: [[time, value], ...]
export function sparkline(points, { fmt = (v) => String(v), label = '' } = {}) {
  const W = 160;
  const H = 36;
  const pad = 5;
  const ys = points.map((p) => p[1]);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const x0 = points[0][0];
  const x1 = points[points.length - 1][0];
  const X = (t) => pad + ((t - x0) / (x1 - x0 || 1)) * (W - pad * 2 - 4);
  const Y = (v) => (hi === lo ? H / 2 : pad + (1 - (v - lo) / (hi - lo)) * (H - pad * 2));
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('');
  const last = points[points.length - 1];
  const text = trf('sparkSummary', `${label} Low ${fmt(lo)}, high ${fmt(hi)}, now ${fmt(last[1])}.`, label, fmt(lo), fmt(hi), fmt(last[1]));
  const S = (tag, attrs, ...kids) => h(tag, { ns: 'svg', ...attrs }, ...kids);
  return S('svg', { class: 'spark', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': text },
    S('title', {}, text),
    S('path', { class: 'area', d: `${d}L${X(x1).toFixed(1)} ${H}L${X(x0).toFixed(1)} ${H}Z` }),
    S('path', { class: 'line', d, 'vector-effect': 'non-scaling-stroke' }),
    S('circle', { class: 'end', cx: X(last[0]), cy: Y(last[1]), r: 3 }),
  );
}

// Stacked daily bars. days: [{ d: 'YYYY-MM-DD', <key>: n, ... }], series: [{ key, name, color }].
// Missing days are drawn as gaps, so the axis stays honest about what was not counted.
export function barChart(box, days, series, { height = 150, slots = 30, label = '', unit = tr('aircraft') } = {}) {
  const sv = (tag, attrs, ...kids) => h(tag, { ns: 'svg', ...attrs }, ...kids);
  const draw = () => {
    const W = Math.max(240, box.clientWidth);
    const H = height;
    const m = { t: 10, r: 8, b: 20, l: 30 };
    const last = days.length ? Date.parse(days[days.length - 1].d) : Date.now();
    const byDay = new Map(days.map((d) => [d.d, d]));
    const cols = Array.from({ length: slots }, (_, i) => new Date(last - (slots - 1 - i) * 864e5).toISOString().slice(0, 10));
    const total = (d) => series.reduce((n, sr) => n + (d?.[sr.key] || 0), 0);
    const max = Math.max(4, ...cols.map((c) => total(byDay.get(c))));
    const ticks = niceTicks(0, max, 3).filter((v) => Number.isInteger(v));
    const top = Math.max(max, ticks[ticks.length - 1] || 0);
    const step = (W - m.l - m.r) / slots;
    const bw = Math.max(3, Math.min(18, step - 2));
    const Y = (v) => m.t + (H - m.t - m.b) * (1 - v / top);
    const svg = sv('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
    for (const v of ticks) {
      svg.append(sv('line', { class: 'grid', x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }));
      svg.append(sv('text', { class: 'tick', x: m.l - 6, y: Y(v) + 3.5, 'text-anchor': 'end' }, String(v)));
    }
    const tip = h('div', { class: 'tip', hidden: true });
    cols.forEach((c, i) => {
      const d = byDay.get(c);
      const x = m.l + i * step + (step - bw) / 2;
      let base = 0;
      const live = series.filter((sr) => d?.[sr.key] > 0);
      live.forEach((sr, k) => {
        const y1 = Y(base + d[sr.key]);
        const y0 = Y(base);
        base += d[sr.key];
        // a 2px gap between segments, and a rounded end on the top one only
        const hgt = Math.max(1, y0 - y1 - (k ? 2 : 0));
        const r = k === live.length - 1 ? Math.min(3, bw / 2, hgt) : 0;
        svg.append(sv('path', { fill: sr.color, d: `M${x} ${y1 + hgt}V${y1 + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y1 + hgt}z` }));
      });
      if (d && !total(d)) svg.append(sv('rect', { class: 'zero', x, y: Y(0) - 1.5, width: bw, height: 1.5 }));
      if (i % Math.ceil(slots / (W < 420 ? 4 : 6)) === 0 || i === slots - 1) svg.append(sv('text', { class: 'tick', x: x + bw / 2, y: H - 5, 'text-anchor': i === slots - 1 ? 'end' : 'middle' }, day.format(new Date(`${c}T12:00:00Z`))));
      // the hover target is the whole column, wider than the bar
      const hit = sv('rect', { x: m.l + i * step, y: m.t, width: step, height: H - m.t - m.b, fill: 'transparent' });
      const show = () => {
        tip.hidden = false;
        tip.replaceChildren(h('b', {}, d ? `${total(d)} ${unit}` : tr('not counted')), h('span', {}, trf('barTip', ` ${day.format(new Date(`${c}T12:00:00Z`))}${d ? `: ${series.map((sr) => `${d[sr.key] || 0} ${sr.name.toLowerCase()}`).join(', ')}` : ''}`, day.format(new Date(`${c}T12:00:00Z`)), d ? series.map((sr) => [sr.name, d[sr.key] || 0]) : null)));
        const half = tip.offsetWidth / 2;
        tip.style.left = `${Math.min(Math.max(x + bw / 2, half), W - half)}px`;
      };
      hit.addEventListener('pointerenter', show);
      hit.addEventListener('pointerdown', show);
      hit.addEventListener('pointerleave', () => { tip.hidden = true; });
      svg.append(hit);
    });
    box.replaceChildren(svg, tip);
  };
  draw();
  new ResizeObserver(draw).observe(box);
}
