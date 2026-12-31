import test from 'node:test';
import assert from 'node:assert';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/mcp.mjs';

async function connectedClient(fetchWbgtFn) {
  const server = createServer({ fetchWbgtFn });
  const client = new Client({ name: 'test-client', version: '9.9' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return client;
}

test('MCP initialize + tools/list exposes 3 tools with schemas', async () => {
  const client = await connectedClient(async () => ({}));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).sort(), ['get_live_wbgt', 'get_mom_wbgt_thresholds', 'list_wbgt_stations']);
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
