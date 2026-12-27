// The language of the page: English, or Spanish when the reader chooses it.
//
// English stays in the code and in the HTML, and is what every function here returns unless Spanish
// is on. The Spanish is in es.js, which is fetched only when Spanish is on.
//
// How to add a string
//   Fixed text: wrap the English in tr() and add a line to TEXT in es.js, keyed by the same English.
//       h('h4', {}, tr('On the ground in Cuba now'))
//       TEXT:   'On the ground in Cuba now': 'En tierra en Cuba ahora',
//   A sentence with a number or a name in it: build the English as before and wrap it in trf(), with
//   a name for the sentence and the values it needs. Add a function of that name to FORMS in es.js
//   that writes the whole Spanish sentence, so that plurals and word order come out right.
//       trf('shipsNamed', `${plural(n, 'ship')} named in nearby waters`, n)
//       FORMS:  shipsNamed: (n) => (n === 1 ? '1 buque nombrado en aguas cercanas' : `${n} buques nombrados en aguas cercanas`),
//   Static HTML: write the English in the page and add its text to TEXT. Nothing else is needed. An
//   element with markup inside it can be keyed whole by its inner HTML, or piece by piece by its text.
//   The same goes for aria-label, title and alt, and for the page's title and description.
//   A value that arrives as data and may or may not be known (a country, a place name): trv(value).
//   Dates: new Intl.DateTimeFormat(LOCALE, ...). Numbers: num() in util.js.
//   Text a source wrote (a headline, a post, a market question, an FAA notice) is never translated.
//   asWritten(item) gives the text to show, and inEnglish(item) says whether it needs the "en inglés" mark.
//   A word that the style sheet writes (content: '...') gets a rule under html[lang="es"] in site.css.
// A string with no Spanish yet shows in English. With Spanish on, window.i18nMissing lists those met.
// New files in assets/ need no registering: scripts/stamp.mjs maps every one of them.
//
// The collector imports util.js and watch.js, which import this file, so nothing here may need a
// browser at import time. Outside a browser the language is English.

export const LANGS = ['en', 'es'];
const KEY = 'lang';
const inBrowser = typeof document !== 'undefined';

// The reader's choice: ?lang=es in the address first, then what was remembered, then English.
let asked = null;
function chosen() {
  if (!inBrowser) return 'en';
  let kept = null;
  try { asked = new URLSearchParams(location.search).get(KEY); } catch { /* no address to read */ }
  try { kept = localStorage.getItem(KEY); } catch { /* storage is blocked */ }
  return [asked, kept].find((v) => LANGS.includes(v)) || 'en';
}

let lang = chosen();
let dict = null;
if (lang === 'es') {
  try {
    dict = await import('./es.js');
  } catch (e) {
    console.error(e);
    lang = 'en'; // the Spanish did not load, so the page stays in English
  }
}

export const LANG = lang;
export const ES = lang === 'es';
// For dates. Numbers are written the same way in both, with a point for decimals.
export const LOCALE = ES ? 'es-CU' : 'en-GB';

const missing = new Set();
if (ES && inBrowser) window.i18nMissing = missing;

// Fixed text.
export function tr(en) {
  if (!ES) return en;
  const es = dict.TEXT[en];
  if (es == null) missing.add(en);
  return es ?? en;
}

// A sentence built from values. en is the English, already built. In Spanish the function called
// name in FORMS builds the sentence from the same values.
export function trf(name, en, ...values) {
  if (!ES) return en;
  const form = dict.FORMS[name];
  if (!form) missing.add(`${name}()`);
  return form ? form(...values) : en;
}

// A value from data, translated when the dictionary knows it and left alone when it does not.
export const trv = (value) => (ES && dict.TEXT[value]) || value;

// ---------- text a source wrote ----------
// item: { title, orig, lang }. orig is the Spanish original of a headline or post that was translated
// to English. In Spanish the original is shown, and English text is shown as written and marked.

export const EN_MARK = 'en inglés';
export const asWritten = (item) => (ES && item.orig) || item.title;
export const inEnglish = (item) => ES && !item.orig && item.lang === 'en';
// For a headline that runs on inside a sentence, where the mark cannot be an element of its own.
export const headline = (item) => (inEnglish(item) ? `${item.title} (${EN_MARK})` : asWritten(item));

// ---------- the page itself ----------

const FLAG =
  '<svg class="cuflag" role="img" aria-label="Bandera de Cuba" viewBox="0 0 60 30"><title>Bandera de Cuba</title>' +
  '<path fill="#002a8f" d="M0 0h60v30H0z"/><path fill="#fff" d="M0 6h60v6H0zM0 18h60v6H0z"/>' +
  '<path fill="#cf142b" d="M0 0l26 15L0 30z"/>' +
  '<path fill="#fff" d="M8.66 10l1.12 3.45h3.64l-2.94 2.14 1.12 3.46-2.94-2.14-2.94 2.14 1.12-3.46-2.94-2.14h3.64z"/></svg>';

const squash = (s) => s.replace(/\s+/g, ' ').trim();

// Puts the Spanish into the static HTML: text, then the attributes that are read out or shown on hover.
function translate(el) {
  if (el.matches('script, style, svg, .lang')) return;
  if (el.children.length) {
    const whole = dict.TEXT[squash(el.innerHTML)];
    if (whole != null) {
      el.innerHTML = whole;
      return;
    }
  }
  for (const node of [...el.childNodes]) {
    if (node.nodeType === 1) translate(node);
    if (node.nodeType !== 3) continue;
    const en = squash(node.data);
    const es = en && dict.TEXT[en];
    if (es == null || es === '') {
      if (en && /[a-z]{2}/i.test(en)) missing.add(en);
      continue;
    }
    node.data = `${/^\s/.test(node.data) ? ' ' : ''}${es}${/\s$/.test(node.data) ? ' ' : ''}`;
  }
}

function translatePage() {
  translate(document.body);
  for (const el of document.querySelectorAll('[aria-label], [title], [alt], meta[name="description"]')) {
    if (el.closest('.lang')) continue;
    for (const name of ['aria-label', 'title', 'alt', 'content']) {
      const en = el.getAttribute(name);
      if (en && dict.TEXT[en] != null) el.setAttribute(name, dict.TEXT[en]);
      else if (en && name !== 'content') missing.add(en);
    }
  }
  document.title = document.title.split(' · ').map((part) => dict.TEXT[part] ?? part).join(' · ');
  // The flag goes beside the name, held on one line with the name's last word.
  const name = document.querySelector('.mast .name');
  if (name) {
    const words = name.textContent.trim().split(' ');
    const last = document.createElement('span');
    last.className = 'flagged';
    last.textContent = `${words.pop()} `;
    last.insertAdjacentHTML('beforeend', FLAG);
    name.replaceChildren(words.length ? `${words.join(' ')} ` : '', last);
  }
}

// The switch in the masthead. Choosing a language remembers it and loads the page again in it.
function wireSwitch() {
  for (const a of document.querySelectorAll('.lang a[hreflang]')) {
    const code = a.getAttribute('hreflang');
    if (code === LANG) a.setAttribute('aria-current', 'true');
    a.addEventListener('click', (e) => {
      e.preventDefault();
      try { localStorage.setItem(KEY, code); } catch { /* the address carries the choice */ }
      const to = new URL(location.href);
      to.searchParams.set(KEY, code);
      location.assign(to);
    });
  }
  // A language asked for in the address (?lang=es) is remembered like one chosen with the switch.
  // Where nothing can be remembered, links to the site's other pages carry the choice instead.
  try {
    if (asked === LANG) localStorage.setItem(KEY, LANG);
  } catch {
    if (ES) document.addEventListener('click', (e) => {
      const a = e.target.closest?.('a[href]');
      if (!a || a.target) return;
      const to = new URL(a.href);
      if (to.origin !== location.origin || to.pathname === location.pathname) return;
      to.searchParams.set(KEY, LANG);
      a.href = to;
    }, true);
  }
}

if (inBrowser) {
  const root = document.documentElement;
  root.lang = LANG;
  try {
    if (ES) translatePage();
    wireSwitch();
  } catch (e) {
    console.error(e);
  }
  root.classList.remove('i18n-wait'); // set by the script in the page's head, which hides the English until now
}
