#!/usr/bin/env node
// Live aircraft feed. While someone has the page open, read aircraft every 20 seconds and push
// them to the relay. Stops as soon as nobody is watching. Run by .github/workflows/live.yml.
//   node scripts/live.mjs          run the feed
//   node scripts/live.mjs --check  exit 0 if someone is watching, 1 if not

import fs from 'node:fs';
import { PLANE_RELAY } from '../assets/config.js';
import { fetchAircraft } from './collect.mjs';

const relay = (PLANE_RELAY || '').replace(/\/$/, '');
const token = process.env.INGEST_TOKEN;
const MAX_MS = (Number(process.env.LIVE_MAX_MIN) || 25) * 60000;
const EVERY_MS = 20000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// true or false as the relay says; null when it could not be reached.
async function wanted() {
  try {
    const res = await fetch(`${relay}/wanted`, { signal: AbortSignal.timeout(10000) });
    return res.ok ? (await res.json()).wanted === true : null;
  } catch {
    return null;
  }
}

if (!relay) {
  console.log('Live feed is off: PLANE_RELAY is empty in assets/config.js.');
  process.exit(process.argv.includes('--check') ? 1 : 0);
}
if (process.argv.includes('--check')) process.exit((await wanted()) === true ? 0 : 1);
if (!token) {
  console.log('Live feed is off: the INGEST_TOKEN secret is not set.');
  process.exit(0);
}

const start = Date.now();
let pushed = 0;
let failed = 0;
let stillWanted = false;
let unreachable = 0;
while (Date.now() - start < MAX_MS) {
  const t0 = Date.now();
  const answer = await wanted();
  // One network blip should not end the feed: stop on a clear "no", or after three misses in a row.
  if (answer === null) {
    if (++unreachable >= 3) break;
    await sleep(5000);
    continue;
  }
  unreachable = 0;
  stillWanted = answer;
  if (!stillWanted) break;
  try {
    const { ac } = await fetchAircraft();
    const res = await fetch(`${relay}/ingest`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ac }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`relay answered ${res.status}`);
    pushed++;
  } catch (e) {
    failed++;
    console.log(`push failed: ${e.message}`);
    if (failed >= 10 && pushed === 0) break;
  }
  await sleep(Math.max(1000, EVERY_MS - (Date.now() - t0)));
}
console.log(`${pushed} updates pushed, ${failed} failed, ${stillWanted ? 'someone is still watching' : 'nobody is watching'}.`);
// Tell the workflow to start the next run straight away if people are still watching.
// Not when every push failed: the schedule will try again, without a tight restart loop.
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `again=${stillWanted && pushed > 0}\n`);
