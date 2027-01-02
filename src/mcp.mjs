#!/usr/bin/env node
// MCP server (stdio), official SDK. Same tools/data as remote
// https://wbgtlog.com/mcp. Live via rate-limited public API only.
import fs from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { fetchWbgt, VERSION } from './client.mjs';

const stations = JSON.parse(fs.readFileSync(new URL('../data/stations.json', import.meta.url), 'utf8'));
const thresholds = JSON.parse(fs.readFileSync(new URL('../data/thresholds.json', import.meta.url), 'utf8'));
export const STATION_SLUGS = ["upper-changi-road-north", "woodlands-street-13", "old-choa-chu-kang-road", "stadium-road", "bishan-street", "bedok-north-street-2", "hougang-stadium", "jurong-west-street-93", "cathay-green", "mandai-wildlife-reserve", "sakra-road", "stirling-road", "tuas-terminal-gateway", "choa-chu-kang-stadium", "yio-chu-kang-stadium", "sentosa-palawan-green", "punggol-north", "upper-pickering-street", "macritchie-reservoir", "marina-barrage", "pasir-ris-walk", "tampines-walk", "evans-road", "outward-bound-singapore-pulau-ubin", "bukit-batok-street-22", "taman-jurong-greens", "sengkang-east-avenue", "bukit-timah-west", "outward-bound-singapore-east-coast"];
const ANNOT = { readOnlyHint: true, destructiveHint: false, idempotentHint: true };
const ok = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value, null, 2) }], structuredContent: value });
const fail = (e) => ({ content: [{ type: 'text', text: String(e?.message || e).slice(0, 500) }], isError: true });

const liveOutput = {
  feed_ts: z.string(), stale: z.boolean().optional(), attribution: z.string().optional(),
  stations: z.array(z.looseObject({ slug: z.string(), name: z.string(), wbgt_c: z.number().nullable() })).max(29),
};
export function createServer({ fetchWbgtFn = fetchWbgt } = {}) {
  const server = new McpServer({ name: 'sg-wbgt', version: VERSION },
    { instructions: "Singapore WBGT + MOM bands. Read-only. Independent, not MOM/NEA endorsed. ≥S$5M construction, shipyards, process industry must measure on site. get_live_wbgt is rate-limited 30/day/IP; on limit do not retry, link https://wbgtlog.com/sg" });
  server.registerTool('get_live_wbgt', {
    title: 'Get live Singapore WBGT',
    description: "Get live WBGT (°C) for Singapore NEA stations. Use when the user asks current heat-stress conditions or whether rest/hydration rules apply now. Do not use for historical records, forecasts, or on-site compliance measurement at ≥S$5M construction/shipyards/process industry. Returns feed_ts, stale flag, NEA attribution and up to 29 stations (slug, name, region, wbgt_c, band, url); pass station to return exactly 1. Rate-limited 30/day/IP; on limit do not retry, link wbgtlog.com/sg.",
    inputSchema: { station: z.enum(STATION_SLUGS).optional()
      .describe('Station slug from list_wbgt_stations. Omit for all 29 stations.') },
    outputSchema: liveOutput,
    annotations: { ...ANNOT, openWorldHint: true },
  }, async ({ station }) => {
    try { return ok(await fetchWbgtFn(station, { clientInfo: server.server.getClientVersion() })); }
    catch (e) { return fail(e); }
  });
  server.registerTool('list_wbgt_stations', {
    title: 'List WBGT stations',
    description: "List the 29 Singapore NEA WBGT stations. Use to find a valid station slug or the nearest station before get_live_wbgt. Do not use for live readings. Returns all 29 stations (slug, name, town_center, region, latitude, longitude); offline, no rate limit.",
    inputSchema: {},
    outputSchema: { stations: z.array(z.looseObject({
      slug: z.string(), name: z.string(),
      region: z.enum(['North', 'North-East', 'East', 'West', 'Central']),
    })).length(29) },
    annotations: { ...ANNOT, openWorldHint: false },
  }, async () => ok({ stations }));
  server.registerTool('get_mom_wbgt_thresholds', {
    title: 'Get MOM WBGT action bands',
    description: "Get MOM Singapore WBGT action bands (EN/ZH). Use to explain what action a WBGT value triggers. Do not use for live readings or as a substitute for mom.gov.sg. Returns 4 bands (LOW <31°C, MODERATE 31–32°C drink ≥300 ml/hr, 10-MIN REST ≥32°C mandatory for heavy work, 15-MIN REST ≥33°C at least 15 min/hr, longer as WBGT rises) plus the on-site-meter boundary; offline, no rate limit.",
    inputSchema: {},
    outputSchema: {
      source: z.string().optional(), boundary_en: z.string().optional(), boundary_zh: z.string().optional(),
      bands: z.array(z.looseObject({ id: z.string(), label_en: z.string() })).length(4),
    },
    annotations: { ...ANNOT, openWorldHint: false },
  }, async () => ok(thresholds));
  return server;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  await createServer().connect(new StdioServerTransport());
}
