#!/usr/bin/env node
// Build step: mark every script and stylesheet address in the published pages with the version being
// published. Browsers keep files from this host for 10 minutes, and without the mark a visitor can get
// a new page with an older script or stylesheet. With it, each page loads one consistent set.
//   node scripts/stamp.mjs <site folder> <version>

import fs from 'node:fs';
import path from 'node:path';

const [dir, version] = process.argv.slice(2);
if (!dir || !version) {
  console.error('usage: node scripts/stamp.mjs <site folder> <version>');
  process.exit(1);
}
const v = encodeURIComponent(version);
const modules = fs.readdirSync(path.join(dir, 'assets')).filter((f) => f.endsWith('.js'));
// Scripts import each other by plain file name. This map sends each of those imports to the marked address.
const map = { imports: Object.fromEntries(modules.map((f) => [`./assets/${f}`, `./assets/${f}?v=${v}`])) };

for (const page of fs.readdirSync(dir).filter((f) => f.endsWith('.html'))) {
  const file = path.join(dir, page);
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/(href|src)="((?:assets|vendor)\/[^"?]+\.(?:css|js))"/g, `$1="$2?v=${v}"`);
  html = html.replace(/<script type="module"/, `<script type="importmap">${JSON.stringify(map)}</script>\n<script type="module"`);
  fs.writeFileSync(file, html);
  console.log(`stamped ${page} with ${version}`);
}
