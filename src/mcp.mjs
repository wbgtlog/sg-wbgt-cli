#!/usr/bin/env node
// MCP server (stdio), official SDK. Same tools/data as remote
// https://wbgtlog.com/mcp. Live via rate-limited public API only.
import fs from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { fetchHistorySummary, fetchWbgt, VERSION } from './client.mjs';
import { calculateRestBreaks, geocodeSingapore, inSingapore, nearestStations } from './tools.mjs';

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
export function createServer({ fetchWbgtFn = fetchWbgt, fetchHistoryFn = fetchHistorySummary, geocodeFn = geocodeSingapore } = {}) {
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

  server.registerTool('find_nearest_wbgt_station', {
    title: 'Find nearest WBGT station',
    description: "Find the nearest Singapore NEA WBGT stations to a location. Pass exactly one location format agents commonly have: latitude+longitude (numbers, WGS84), postal_code (6-digit Singapore postal code, e.g. \"756948\"), or address (free text, e.g. \"Canberra Walk, Singapore\"). Postal/address are geocoded via OpenStreetMap Nominatim from this machine. Returns up to 5 stations nearest-first (slug, name, region, distance_km, url) plus live wbgt_c/band for the nearest when the public API quota allows. Use before get_live_wbgt when the user gives a place, not a station. Do not use for on-site compliance measurement at ≥S$5M construction/shipyards/process industry.",
    inputSchema: {
      latitude: z.number().min(1.15).max(1.5).optional().describe('WGS84 latitude in Singapore; pass with longitude.'),
      longitude: z.number().min(103.55).max(104.1).optional().describe('WGS84 longitude in Singapore; pass with latitude.'),
      postal_code: z.string().regex(/^\d{6}$/).optional().describe('6-digit Singapore postal code.'),
      address: z.string().min(1).max(200).optional().describe('Free-text Singapore address or place name.'),
      limit: z.number().int().min(1).max(5).optional().describe('Stations to return, nearest first. Default 3.'),
    },
    outputSchema: {
      query: z.looseObject({ latitude: z.number(), longitude: z.number() }),
      stations: z.array(z.looseObject({ slug: z.string(), name: z.string(), distance_km: z.number() })).min(1).max(5),
      feed_ts: z.string().optional(), note: z.string().optional(),
    },
    annotations: { ...ANNOT, openWorldHint: true },
  }, async ({ latitude, longitude, postal_code, address, limit }) => {
    try {
      const hasCoords = latitude !== undefined || longitude !== undefined;
      const queryText = postal_code ?? address ?? null;
      if (hasCoords === (queryText != null) || (postal_code !== undefined && address !== undefined))
        throw new Error('Pass exactly one location: latitude+longitude, postal_code (6 digits), or address (free text).');
      let lat, lng, resolved;
      if (hasCoords) {
        lat = latitude; lng = longitude;
        if (!inSingapore(lat, lng)) throw new Error('Coordinates are outside Singapore (lat 1.15-1.50, lng 103.55-104.10).');
      } else {
        const geo = await geocodeFn(queryText);
        if (!geo) throw new Error(`No Singapore location matched: ${String(queryText).slice(0, 80)}. Check the postal code/address, or pass latitude+longitude.`);
        lat = geo.latitude; lng = geo.longitude; resolved = geo.display_name;
      }
      const found = nearestStations(lat, lng, limit ?? 3);
      let feedTs;
      try {
        const live = await fetchWbgtFn(found[0].slug, { clientInfo: server.server.getClientVersion() });
        if (live.stations?.[0]) {
          found[0].wbgt_c = live.stations[0].wbgt_c;
          found[0].band = live.stations[0].band ?? null;
          feedTs = live.feed_ts;
        }
      } catch { /* quota/unavailable: distance-only result */ }
      return ok({
        query: { latitude: lat, longitude: lng, ...(resolved ? { resolved } : {}) },
        stations: found, ...(feedTs ? { feed_ts: feedTs } : {}),
        note: 'Nearest NEA station is a regional reference, not an on-site measurement. ≥S$5M construction, shipyards and process industry must measure on site.',
      });
    } catch (e) { return fail(e); }
  });
  server.registerTool('calculate_rest_breaks', {
    title: 'Calculate MOM rest breaks',
    description: "Calculate MOM Singapore rest breaks for a WBGT value or a station's live reading. Pass wbgt_c (number, offline) or station (slug, live via the rate-limited public API); work_intensity heavy|moderate|light (default heavy), shift_hours 1-16 (default 8). Returns band, rest_min_per_hour, hydration, total rest and an hour-by-hour schedule. Rest minutes are specified for heavy physical work only (≥32°C: ≥10 min/hr mandatory; ≥33°C: at least 15 min/hr, longer as WBGT rises); for moderate/light work rest_min_per_hour is null — do not invent a number. Do not use as a substitute for mom.gov.sg or on-site measurement where required.",
    inputSchema: {
      wbgt_c: z.number().min(15).max(45).optional().describe('WBGT in °C. Pass this or station.'),
      station: z.enum(STATION_SLUGS).optional().describe('Station slug for the live reading. Pass this or wbgt_c.'),
      work_intensity: z.enum(['heavy', 'moderate', 'light']).optional().describe('Default heavy.'),
      shift_hours: z.number().int().min(1).max(16).optional().describe('Shift length in hours. Default 8.'),
    },
    outputSchema: {
      wbgt_c: z.number(), band: z.string(), label_en: z.string(), work_intensity: z.string(),
      rest_min_per_hour: z.number().nullable(), rest_basis: z.string(),
      hydration_ml_per_hour: z.number().nullable(),
      shift_hours: z.number(), total_rest_min: z.number().nullable(),
      schedule: z.array(z.looseObject({ hour: z.number(), rest_min: z.number() })).max(16),
      action_en: z.string(), boundary_en: z.string().optional(),
      station: z.string().optional(), feed_ts: z.string().optional(),
    },
    annotations: { ...ANNOT, openWorldHint: true },
  }, async ({ wbgt_c, station, work_intensity, shift_hours }) => {
    try {
      if ((wbgt_c !== undefined) === (station !== undefined))
        throw new Error('Pass exactly one of wbgt_c (number) or station (slug for the live reading).');
      let value = wbgt_c, extra = {};
      if (station !== undefined) {
        const live = await fetchWbgtFn(station, { clientInfo: server.server.getClientVersion() });
        if (live.stations?.[0]?.wbgt_c == null)
          throw new Error(`No live reading for ${station} right now. Pass wbgt_c, or see https://wbgtlog.com/sg/stations/${station}`);
        value = live.stations[0].wbgt_c;
        extra = { station, feed_ts: live.feed_ts };
      }
      return ok({ ...calculateRestBreaks(value, work_intensity ?? 'heavy', shift_hours ?? 8), ...extra });
    } catch (e) { return fail(e); }
  });
  server.registerTool('get_wbgt_history_summary', {
    title: 'Get WBGT peak summary',
    description: "Get a past-24h or past-7-days WBGT peak summary for one station: peak_c, peak_at, hours ≥32°C/≥33°C (hourly peak = highest observed 15-min reading that hour), completeness and daily peaks (7d). Pass station slug and window past_24h|past_7_days (default past_7_days). Via the rate-limited public API (30/day/IP). Summary only — do not use for full historical records or audit exports (https://wbgtlog.com/sg/reports); NO DATA gaps are never estimated.",
    inputSchema: {
      station: z.enum(STATION_SLUGS).describe('Station slug from list_wbgt_stations.'),
      window: z.enum(['past_24h', 'past_7_days']).optional().describe('Default past_7_days.'),
    },
    outputSchema: {
      station: z.string(), window: z.string(), feed_ts: z.string(),
      stale: z.boolean().optional(), peak_c: z.number().nullable(),
      peak_at: z.string().nullable().optional(),
      hours_gte_32: z.number(), hours_gte_33: z.number(),
      completeness_ratio: z.number().nullable().optional(),
      daily_peaks: z.array(z.looseObject({ date: z.string() })).max(8).optional(),
      note: z.string().optional(), attribution: z.string().optional(),
    },
    annotations: { ...ANNOT, openWorldHint: true },
  }, async ({ station, window }) => {
    try {
      return ok(await fetchHistoryFn(station, window ?? 'past_7_days',
        { clientInfo: server.server.getClientVersion() }));
    } catch (e) { return fail(e); }
  });
  return server;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  await createServer().connect(new StdioServerTransport());
}
