import test from 'node:test';
import assert from 'node:assert';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/mcp.mjs';

async function connectedClient(fetchWbgtFn) {
  const server = createServer({ fetchWbgtFn });
  const client = new Client({ name: 'test-client', version: '0.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return client;
}

test('MCP initialize + tools/list exposes 3 tools with schemas', async () => {
  const client = await connectedClient(async () => ({}));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).sort(), ['wbgt_now', 'wbgt_stations', 'wbgt_thresholds']);
  const now = tools.find(t => t.name === 'wbgt_now');
  assert.equal(now.inputSchema.type, 'object');
  assert.ok(now.inputSchema.properties.station);
  await client.close();
});

test('MCP wbgt_now calls mocked API, offline tools work', async () => {
  let seen;
  const client = await connectedClient(async (station) => {
    seen = station;
    return { feed_ts: '2026-12-31T09:00:00+08:00', stations: [{ slug: station, name: 'Tuas', wbgt_c: 31.2 }] };
  });
  const res = await client.callTool({ name: 'wbgt_now', arguments: { station: 'tuas-terminal-gateway' } });
  assert.equal(seen, 'tuas-terminal-gateway');
  assert.match(res.content[0].text, /31\.2/);

  const stations = await client.callTool({ name: 'wbgt_stations', arguments: {} });
  assert.equal(JSON.parse(stations.content[0].text).stations.length, 29);
  const th = await client.callTool({ name: 'wbgt_thresholds', arguments: {} });
  assert.equal(JSON.parse(th.content[0].text).bands.length, 4);
  await client.close();
});

test('MCP rejects invalid station input', async () => {
  const client = await connectedClient(async () => ({}));
  const res = await client.callTool({ name: 'wbgt_now', arguments: { station: '../etc/passwd' } })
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
  const res = await client.callTool({ name: 'wbgt_now', arguments: {} });
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /Rate limited/);
  assert.equal(calls, 1);
  await client.close();
});
