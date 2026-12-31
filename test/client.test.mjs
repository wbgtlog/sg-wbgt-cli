import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.WBGTLOG_CACHE_FILE = path.join(os.tmpdir(), `sg-wbgt-test-${process.pid}.json`);
const { fetchWbgt, MAX_RESPONSE_BYTES } = await import('../src/client.mjs');

const okBody = { feed_ts: '2026-12-31T09:00:00+08:00', stale: false, attribution: 'NEA', stations: [] };
const jsonRes = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => 'application/json' },
  text: async () => JSON.stringify(body),
});

test('stations + thresholds offline data', () => {
  const stations = JSON.parse(fs.readFileSync(new URL('../data/stations.json', import.meta.url), 'utf8'));
  assert.equal(stations.length, 29);
  const th = JSON.parse(fs.readFileSync(new URL('../data/thresholds.json', import.meta.url), 'utf8'));
  assert.equal(th.bands.length, 4);
  assert.match(th.bands[2].action_en, /10 minutes.*mandatory/);
});

test('live fetch uses WBGTLog API only and caches', async () => {
  let calls = 0;
  const fetchFn = async (url, opts) => {
    calls++;
    assert.match(url, /^https:\/\/wbgtlog\.com\/api\/public\/wbgt$/);
    assert.ok(opts.signal, 'timeout signal passed');
    assert.equal(opts.redirect, 'error');
    return jsonRes(okBody);
  };
  await fetchWbgt(undefined, { fetchFn, nowMs: 1000 });
  await fetchWbgt(undefined, { fetchFn, nowMs: 2000 });
  assert.equal(calls, 1);
});

test('429 guides to site/bot, no retry', async () => {
  let calls = 0;
  const fetchFn = async () => { calls++; return jsonRes({ error: 'rate_limited' }, 429); };
  await assert.rejects(fetchWbgt('tuas', { fetchFn, nowMs: 10_000_000 }), /wbgtlog\.com\/sg.*t\.me\/wbgtlog_bot/s);
  assert.equal(calls, 1);
});

test('invalid station slug rejected before fetch', async () => {
  let calls = 0;
  const fetchFn = async () => { calls++; return jsonRes(okBody); };
  for (const bad of ['../etc', 'Tuas Terminal', 'a b', '-x', 'x'.repeat(81), '']) {
    await assert.rejects(fetchWbgt(bad, { fetchFn, nowMs: 20_000_000 }));
  }
  assert.equal(calls, 0);
});

test('oversized response rejected', async () => {
  const fetchFn = async () => ({
    ok: true, status: 200,
    headers: { get: () => 'application/json' },
    text: async () => 'x'.repeat(MAX_RESPONSE_BYTES + 1),
  });
  await assert.rejects(fetchWbgt('bedok', { fetchFn, nowMs: 30_000_000 }), /size cap/);
});

test('non-JSON and malformed payload rejected', async () => {
  const html = async () => ({
    ok: true, status: 200,
    headers: { get: () => 'text/html' },
    text: async () => '<html></html>',
  });
  await assert.rejects(fetchWbgt('bishan', { fetchFn: html, nowMs: 40_000_000 }), /non-JSON/);
  const bad = async () => jsonRes({ stations: 'nope' });
  await assert.rejects(fetchWbgt('hougang', { fetchFn: bad, nowMs: 50_000_000 }));
});

test('timeout surfaces as clear error', async () => {
  const fetchFn = async () => { const e = new Error('timed out'); e.name = 'TimeoutError'; throw e; };
  await assert.rejects(fetchWbgt('woodlands', { fetchFn, nowMs: 60_000_000 }), /timed out/);
});

test('UA attribution: sanitized clientInfo, fallback package only, no X headers', async () => {
  const { buildUserAgent, sanitizeUaToken } = await import('../src/client.mjs');
  assert.equal(buildUserAgent({ name: 'Claude Code', version: '1.2.3' }),
    'sg-wbgt-mcp/0.1.0 Claude-Code/1.2.3 (+https://wbgtlog.com/sg)');
  assert.equal(buildUserAgent(undefined), 'sg-wbgt-mcp/0.1.0 (+https://wbgtlog.com/sg)');
  assert.equal(buildUserAgent({ name: '!!!', version: '1' }), 'sg-wbgt-mcp/0.1.0 (+https://wbgtlog.com/sg)');
  assert.equal(buildUserAgent({ name: 'a/b\\c:d;e\r\nX-Evil: 1', version: 'v 1' }).includes('\n'), false);
  assert.equal(sanitizeUaToken('x'.repeat(100)).length, 32);
  let seen;
  const fetchFn = async (url, opts) => { seen = opts.headers; return jsonRes(okBody); };
  await fetchWbgt('jurong-east', { fetchFn, nowMs: 70_000_000, clientInfo: { name: 'Cursor', version: '0.50' } });
  assert.equal(seen['user-agent'], 'sg-wbgt-mcp/0.1.0 Cursor/0.50 (+https://wbgtlog.com/sg)');
  assert.deepEqual(Object.keys(seen).sort(), ['accept', 'user-agent']);
});
