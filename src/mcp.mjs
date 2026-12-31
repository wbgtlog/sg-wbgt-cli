#!/usr/bin/env node
// MCP server (stdio) built on the official Model Context Protocol
// TypeScript SDK. Tools: wbgt_now (live via the rate-limited
// WBGTLog public API), wbgt_stations / wbgt_thresholds (offline).
// No credentials, no direct NEA access.
import fs from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { fetchWbgt, stationSlugSchema, VERSION } from './client.mjs';

const stations = JSON.parse(fs.readFileSync(new URL('../data/stations.json', import.meta.url), 'utf8'));
const thresholds = JSON.parse(fs.readFileSync(new URL('../data/thresholds.json', import.meta.url), 'utf8'));

const text = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] });
const errorText = (e) => ({
  content: [{ type: 'text', text: String(e?.message || e).slice(0, 500) }],
  isError: true,
});

export function createServer({ fetchWbgtFn = fetchWbgt } = {}) {
  const server = new McpServer({ name: 'sg-wbgt', version: VERSION });

  server.registerTool(
    'wbgt_now',
    {
      title: 'Live Singapore WBGT',
      description:
        'Live WBGT (Wet Bulb Globe Temperature) in °C for Singapore NEA stations, with feed timestamp, stale flag and NEA attribution, via the rate-limited WBGTLog public API (30 requests/day/IP, 5-minute cache, no credentials). Optional station slug filter; omit for all 29 stations. On rate limit, do not retry — link wbgtlog.com/sg.',
      inputSchema: {
        station: stationSlugSchema.optional().describe('Station slug, e.g. tuas-terminal-gateway. Omit for all stations.'),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ station }) => {
      try { return text(await fetchWbgtFn(station)); } catch (e) { return errorText(e); }
    },
  );

  server.registerTool(
    'wbgt_stations',
    {
      title: 'List WBGT stations',
      description: 'List all 29 Singapore NEA WBGT stations with slug, name, town centre, region (North/South/East/West/Central) and latitude/longitude, from offline bundled data. Use it to find the correct slug or nearest station before calling wbgt_now.',
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => text({ stations }),
  );

  server.registerTool(
    'wbgt_thresholds',
    {
      title: 'MOM WBGT action bands',
      description: 'MOM Singapore WBGT heat-stress action bands in EN/ZH — LOW below 31°C, MODERATE 31–32°C (drink ≥300 ml/hr), 10-MIN REST at ≥32°C (mandatory shaded rest for heavy work), 15-MIN REST at ≥33°C (recommended) — plus the applicability boundary: ≥S$5M construction, shipyards and process industry must measure on site. Offline summary; verify at mom.gov.sg.',
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => text(thresholds),
  );

  return server;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = createServer();
  await server.connect(new StdioServerTransport());
}
