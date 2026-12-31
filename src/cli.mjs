#!/usr/bin/env node
import fs from 'node:fs';
import { fetchWbgt } from './client.mjs';

const stations = JSON.parse(fs.readFileSync(new URL('../data/stations.json', import.meta.url), 'utf8'));
const thresholds = JSON.parse(fs.readFileSync(new URL('../data/thresholds.json', import.meta.url), 'utf8'));
const [cmd, arg] = process.argv.slice(2);

function bandFor(tempC) {
  return thresholds.bands.find(b =>
    (b.min_c == null || tempC >= b.min_c) && (b.max_c_exclusive == null || tempC < b.max_c_exclusive));
}

if (cmd === 'stations') {
  for (const s of stations) console.log(`${s.slug}\t${s.name}\t${s.region}`);
} else if (cmd === 'thresholds') {
  for (const b of thresholds.bands) console.log(`${b.label_en}: ${b.action_en}`);
  console.log(thresholds.boundary_en);
} else if (cmd === 'now' || cmd === undefined) {
  const body = await fetchWbgt(arg);
  console.log(`Feed ${body.feed_ts}${body.stale ? ' (STALE)' : ''} · ${body.attribution}`);
  for (const s of body.stations) {
    const band = s.wbgt_c == null ? 'NO DATA' : bandFor(s.wbgt_c).label_en;
    console.log(`${s.name}\t${s.wbgt_c == null ? '—' : s.wbgt_c.toFixed(1) + '°C'}\t${band}\t${s.url}`);
  }
} else {
  console.error('Usage: sg-wbgt [now [station-slug] | stations | thresholds]');
  process.exit(2);
}
