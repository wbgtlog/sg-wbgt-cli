import test from 'node:test';
import assert from 'node:assert';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/mcp.mjs';

async function connectedClient(fetchWbgtFn, extra = {}) {
  const server = createServer({ fetchWbgtFn, ...extra });
  const client = new Client({ name: 'test-client', version: '9.9' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return client;
}

test('MCP initialize + tools/list exposes 6 tools with schemas', async () => {
  const client = await connectedClient(async () => ({}));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).sort(), ['calculate_rest_breaks', 'find_nearest_wbgt_station', 'get_live_wbgt', 'get_mom_wbgt_thresholds', 'get_wbgt_history_summary', 'list_wbgt_stations']);
  const now = tools.find(t => t.name === 'get_live_wbgt');
  assert.equal(now.inputSchema.type, 'object');
  assert.equal(now.inputSchema.properties.station.enum.length, 29);
  assert.ok(now.outputSchema && tools.every(t => t.outputSchema));
  assert.ok(tools.every(t => t.annotations.readOnlyHint && t.annotations.destructiveHint === false && t.annotations.idempotentHint && 'openWorldHint' in t.annotations));
  await client.close();
});

test('MCP get_live_wbgt calls mocked API, offline tools work', async () => {
  let seen; let seenOpts;
  const client = await connectedClient(async (station, opts) => {
    seen = station; seenOpts = opts;
    return { feed_ts: '2026-12-31T09:00:00+08:00', stations: [{ slug: station, name: 'Tuas', wbgt_c: 31.2 }] };
  });
  const res = await client.callTool({ name: 'get_live_wbgt', arguments: { station: 'tuas-terminal-gateway' } });
  assert.equal(seen, 'tuas-terminal-gateway');
  assert.deepEqual(seenOpts.clientInfo, { name: 'test-client', version: '9.9' });
  assert.match(res.content[0].text, /31\.2/);
  assert.equal(res.structuredContent.stations[0].wbgt_c, 31.2);

  const stations = await client.callTool({ name: 'list_wbgt_stations', arguments: {} });
  assert.equal(JSON.parse(stations.content[0].text).stations.length, 29);
  const th = await client.callTool({ name: 'get_mom_wbgt_thresholds', arguments: {} });
  assert.equal(JSON.parse(th.content[0].text).bands.length, 4);
  await client.close();
});

test('MCP rejects invalid station input', async () => {
  const client = await connectedClient(async () => ({}));
  const res = await client.callTool({ name: 'get_live_wbgt', arguments: { station: '../etc/passwd' } })
    .catch(e => ({ isError: true, content: [{ text: String(e.message) }] }));
  assert.equal(res.isError, true);
  await client.close();
});

test('MCP rate-limit error is surfaced, not retried', async () => {
  let calls = 0;
  const client = await connectedClient(async () => {
    calls++;
    throw new Error('Rate limited by WBGTLog public API (30/day/IP). Do not retry. Live readings: https://wbgtlog.com/sg');
  });
  const res = await client.callTool({ name: 'get_live_wbgt', arguments: {} });
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /Rate limited/);
  assert.equal(calls, 1);
  await client.close();
});

test('MCP find_nearest by coordinates + postal (mocked geocode)', async () => {
  const client = await connectedClient(
    async (station) => ({ feed_ts: '2027-01-02T19:00:00+08:00',
      stations: [{ slug: station, name: 'X', wbgt_c: 30.1, band: 'low' }] }),
    { geocodeFn: async () => ({ latitude: 1.4475307, longitude: 103.8283242,
        display_name: '756948, Sembawang, Singapore' }) });
  const byCoords = await client.callTool({ name: 'find_nearest_wbgt_station',
    arguments: { latitude: 1.2805, longitude: 103.8695, limit: 2 } });
  assert.equal(byCoords.structuredContent.stations[0].slug, 'marina-barrage');
  assert.equal(byCoords.structuredContent.stations[0].wbgt_c, 30.1);
  const byPostal = await client.callTool({ name: 'find_nearest_wbgt_station',
    arguments: { postal_code: '756948' } });
  assert.match(byPostal.structuredContent.query.resolved, /756948/);
  assert.ok(byPostal.structuredContent.stations[0].distance_km < 6);
  const bad = await client.callTool({ name: 'find_nearest_wbgt_station', arguments: {} });
  assert.equal(bad.isError, true);
  await client.close();
});

test('MCP calculate_rest_breaks bands + history summary', async () => {
  const client = await connectedClient(
    async (station) => ({ feed_ts: '2027-01-02T19:00:00+08:00',
      stations: [{ slug: station, name: 'X', wbgt_c: 32.6, band: 'mandatory_rest' }] }),
    { fetchHistoryFn: async (station, window) => ({ station, window,
        feed_ts: '2027-01-02T19:00:00+08:00', peak_c: 33.2, hours_gte_32: 5, hours_gte_33: 1 }) });
  const heavy = await client.callTool({ name: 'calculate_rest_breaks',
    arguments: { wbgt_c: 33.5, shift_hours: 4 } });
  assert.equal(heavy.structuredContent.rest_min_per_hour, 15);
  assert.equal(heavy.structuredContent.total_rest_min, 60);
  const light = await client.callTool({ name: 'calculate_rest_breaks',
    arguments: { wbgt_c: 33.5, work_intensity: 'light' } });
  assert.equal(light.structuredContent.rest_min_per_hour, null);
  const live = await client.callTool({ name: 'calculate_rest_breaks',
    arguments: { station: 'tuas-terminal-gateway' } });
  assert.equal(live.structuredContent.rest_min_per_hour, 10);
  const hist = await client.callTool({ name: 'get_wbgt_history_summary',
    arguments: { station: 'tuas-terminal-gateway', window: 'past_24h' } });
  assert.equal(hist.structuredContent.peak_c, 33.2);
  assert.equal(hist.structuredContent.window, 'past_24h');
  await client.close();
});
