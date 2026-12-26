// Sources and method page: the level table, source health and the account directory.
import { $, h, link, getJson, since } from './util.js';
import { LEVELS } from './watch.js';
import { ACCOUNTS, LINKS } from './directory.js';

$('#levels tbody').replaceChildren(...LEVELS.map((l) => h('tr', {}, h('td', {}, l.name), h('td', {}, l.rule))));

$('#accounts').replaceChildren(
  ...ACCOUNTS.map((g) => h('section', {}, h('h3', {}, g.group), h('ul', {}, g.items.map(([handle, who]) => h('li', {}, link(`https://x.com/${handle}`, `@${handle}`), h('span', {}, who)))))),
);
$('#links').replaceChildren(...LINKS.map(([label, url, what]) => h('li', {}, link(url, label), h('span', {}, what))));

const KIND = { independent: 'Independent press', state: 'Cuban state media', world: 'World press', official: 'Official', rumor: 'Unverified', signal: 'Signal' };
getJson(`data/status.json?t=${Date.now()}`)
  .then((st) => {
    const src = st.sources || [];
    const on = src.filter((x) => !x.off);
    $('#health-summary').textContent = `${on.filter((x) => x.ok).length} of ${on.length} sources answered at the last collection, ${since(st.generatedAt)}.`;
    $('#health-rows').replaceChildren(
      ...src
        .slice()
        .sort((a, b) => Number(a.ok) - Number(b.ok))
        .map((x) =>
          h('tr', {},
            h('td', {}, x.name),
            h('td', {}, KIND[x.group] || x.group),
            h('td', {}, h('span', { class: `pill ${x.ok ? 'is-good' : x.off ? '' : 'is-bad'}` }, x.ok ? 'OK' : x.off ? 'Waiting' : 'Failed')),
            h('td', { class: 'n' }, x.ok ? x.count : ''),
            h('td', {}, x.ok ? '' : `${x.error}${x.lastOk ? `. Last worked ${since(x.lastOk)}` : ''}`),
          ),
        ),
    );
  })
  .catch(() => {
    $('#health-summary').textContent = 'Source status is not available yet.';
  });
