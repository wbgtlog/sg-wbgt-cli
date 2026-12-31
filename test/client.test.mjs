import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.WBGTLOG_CACHE_FILE = path.join(os.tmpdir(), `sg-wbgt-test-${process.pid}.json`);
const { fetchWbgt } = await import('../src/client.mjs');

test('stations + thresholds offline data', () => {
  const stations = JSON.parse(fs.readFileSync(new URL('../data/stations.json', import.meta.url), 'utf8'));
  assert.equal(stations.length, 29);
  const th = JSON.parse(fs.readFileSync(new URL('../data/thresholds.json', import.meta.url), 'utf8'));
  assert.equal(th.bands.length, 4);
  assert.match(th.bands[2].action_en, /10 minutes.*mandatory/);
});

test('live fetch uses WBGTLog API only and caches', async () => {
  let calls = 0;
  const fetchFn = async url => {
    calls++;
    assert.match(url, /^https:\/\/wbgtlog\.com\/api\/public\/wbgt/);
    return { ok: true, status: 200, json: async () => ({ stations: [] }) };
  };
  await fetchWbgt(undefined, { fetchFn, nowMs: 1000 });
  await fetchWbgt(undefined, { fetchFn, nowMs: 2000 });
  assert.equal(calls, 1);
});

test('429 guides to site/bot', async () => {
  const fetchFn = async () => ({ ok: false, status: 429, json: async () => ({ error: 'rate_limited' }) });
  await assert.rejects(fetchWbgt('x', { fetchFn, nowMs: 10_000_000 }), /wbgtlog\.com\/sg.*t\.me\/wbgtlog_bot/s);
});
