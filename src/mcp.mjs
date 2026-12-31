#!/usr/bin/env node
// Minimal MCP server (stdio, JSON-RPC 2.0, no dependencies).
// Tools: wbgt_now (live via WBGTLog public API), wbgt_stations and
// wbgt_thresholds (offline bundled data).
import fs from 'node:fs';
import readline from 'node:readline';
import { fetchWbgt } from './client.mjs';

const stations = JSON.parse(fs.readFileSync(new URL('../data/stations.json', import.meta.url), 'utf8'));
const thresholds = JSON.parse(fs.readFileSync(new URL('../data/thresholds.json', import.meta.url), 'utf8'));

const TOOLS = [
  { name: 'wbgt_now', description: 'Live WBGT for Singapore NEA stations via the rate-limited WBGTLog public API. Optional station slug filter.',
    inputSchema: { type: 'object', properties: { station: { type: 'string', description: 'Station slug, e.g. tuas-terminal-gateway' } } } },
  { name: 'wbgt_stations', description: 'List the 29 Singapore NEA WBGT stations (offline).', inputSchema: { type: 'object', properties: {} } },
  { name: 'wbgt_thresholds', description: 'MOM WBGT action bands and boundary (offline summary).', inputSchema: { type: 'object', properties: {} } },
];

async function callTool(name, args = {}) {
  if (name === 'wbgt_now') return fetchWbgt(args.station);
  if (name === 'wbgt_stations') return { stations };
  if (name === 'wbgt_thresholds') return thresholds;
  throw new Error(`unknown tool ${name}`);
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', async line => {
  let msg; try { msg = JSON.parse(line); } catch { return; }
  const reply = result => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }) + '\n');
  const fail = message => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message } }) + '\n');
  try {
    if (msg.method === 'initialize') reply({ protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'sg-wbgt-cli', version: '0.1.0' } });
    else if (msg.method === 'tools/list') reply({ tools: TOOLS });
    else if (msg.method === 'tools/call') {
      const out = await callTool(msg.params?.name, msg.params?.arguments);
      reply({ content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] });
    } else if (msg.id != null) fail(`unknown method ${msg.method}`);
  } catch (e) { if (msg.id != null) fail(e.message); }
});
