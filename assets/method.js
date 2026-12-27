// Sources and method page: the level table, source health and the account directory.
import { $, h, link, getJson, since } from './util.js';
import { LEVELS } from './watch.js';
import { ACCOUNTS, LINKS } from './directory.js';
import { tr, trf, trv } from './i18n.js';

$('#levels tbody').replaceChildren(...LEVELS.map((l) => h('tr', {}, h('td', {}, l.name), h('td', {}, l.rule))));

$('#accounts').replaceChildren(
  ...ACCOUNTS.map((g) => h('section', {}, h('h3', {}, tr(g.group)), h('ul', {}, g.items.map(([handle, who]) => h('li', {}, link(`https://x.com/${handle}`, `@${handle}`), h('span', {}, tr(who))))))),
);
$('#links').replaceChildren(...LINKS.map(([label, url, what]) => h('li', {}, link(url, tr(label)), h('span', {}, tr(what)))));

const KIND = { independent: tr('Independent press'), state: tr('Cuban state media'), world: tr('World press'), official: tr('Official'), rumor: tr('Unverified'), signal: tr('Signal') };
getJson(`data/status.json?t=${Date.now()}`)
  .then((st) => {
    const src = st.sources || [];
    const on = src.filter((x) => !x.off);
    $('#health-summary').textContent = trf('sourcesAnswered', `${on.filter((x) => x.ok).length} of ${on.length} sources answered at the last collection, ${since(st.generatedAt)}.`, on.filter((x) => x.ok).length, on.length, since(st.generatedAt));
    $('#health-rows').replaceChildren(
      ...src
        .slice()
        .sort((a, b) => Number(a.ok) - Number(b.ok))
        .map((x) =>
          h('tr', {},
            h('td', {}, trv(x.name)),
            h('td', {}, KIND[x.group] || x.group),
            h('td', {}, h('span', { class: `pill ${x.ok ? 'is-good' : x.off ? '' : 'is-bad'}` }, x.ok ? tr('OK') : x.off ? tr('Waiting') : tr('Failed'))),
            h('td', { class: 'n' }, x.ok ? x.count : ''),
            h('td', {}, x.ok ? '' : `${trv(x.error)}${x.lastOk ? trf('lastWorked', `. Last worked ${since(x.lastOk)}`, since(x.lastOk)) : ''}`),
          ),
        ),
    );
  })
  .catch(() => {
    $('#health-summary').textContent = tr('Source status is not available yet.');
  });
