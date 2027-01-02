// Live queries go ONLY through the WBGTLog public API (rate-limited,
// 30/day/IP). No direct NEA/data.gov.sg bypass, no credentials.
// Hardening: station-slug validation, request timeout, response
// size cap, content-type check, 5-minute local cache, explicit
// 429 handling (never auto-retry a rate limit).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';

export const API_BASE = 'https://wbgtlog.com';
export const CACHE_TTL_MS = 5 * 60_000;
export const TIMEOUT_MS = 10_000;
export const MAX_RESPONSE_BYTES = 256 * 1024;
export const VERSION = '0.1.0';

export const stationSlugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'station must be a lowercase slug');

const stationReadingSchema = z.looseObject({
  slug: z.string().max(80),
  name: z.string().max(200),
  wbgt_c: z.number().min(10).max(50).nullable(),
  url: z.string().max(300).optional(),
});

export const wbgtResponseSchema = z.looseObject({
  feed_ts: z.string().max(64),
  stale: z.boolean().optional(),
  attribution: z.string().max(300).optional(),
  stations: z.array(stationReadingSchema).max(64),
});

// UA attribution: package + sanitized MCP clientInfo (name/version
// only, [A-Za-z0-9._-] kept, truncated). No X-* headers, no PII.
export function sanitizeUaToken(value, max = 32) {
  if (typeof value !== 'string') return '';
  return value.replace(/[^A-Za-z0-9._-]/g, '-').replace(/-{2,}/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '').slice(0, max).replace(/[-._]+$/, '');
}
export function buildUserAgent(clientInfo) {
  const name = sanitizeUaToken(clientInfo?.name);
  const version = sanitizeUaToken(clientInfo?.version, 24);
  const client = name ? ` ${name}${version ? `/${version}` : ''}` : '';
  return `sg-wbgt-mcp/${VERSION}${client} (+https://wbgtlog.com/sg)`;
}

const cacheFile = () => process.env.WBGTLOG_CACHE_FILE
  || path.join(os.tmpdir(), 'sg-wbgt-mcp-cache.json');

async function readBodyCapped(res) {
  const type = res.headers?.get?.('content-type') || '';
  if (type && !type.includes('application/json')) {
    throw new Error(`WBGTLog API returned non-JSON content (${type.slice(0, 60)})`);
  }
  if (typeof res.text === 'function') {
    const text = await res.text();
    if (Buffer.byteLength(text) > MAX_RESPONSE_BYTES) {
      throw new Error('WBGTLog API response exceeded size cap');
    }
    try { return JSON.parse(text); } catch { return {}; }
  }
  return res.json().catch(() => ({}));
}

export async function fetchWbgt(station, { fetchFn = fetch, nowMs = Date.now(), timeoutMs = TIMEOUT_MS, clientInfo } = {}) {
  const slug = station === undefined ? undefined : stationSlugSchema.parse(station);
  const key = slug || 'all';
  try {
    const cached = JSON.parse(fs.readFileSync(cacheFile(), 'utf8'));
    if (cached.key === key && nowMs - cached.at < CACHE_TTL_MS) {
      return wbgtResponseSchema.parse(cached.body);
    }
  } catch { /* no usable cache */ }

  const url = `${API_BASE}/api/public/wbgt${slug ? `?station=${encodeURIComponent(slug)}` : ''}`;
  let res;
  try {
    res = await fetchFn(url, {
      headers: { 'user-agent': buildUserAgent(clientInfo), accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'error',
    });
  } catch (e) {
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError') {
      throw new Error(`WBGTLog API timed out after ${timeoutMs}ms. Live readings: https://wbgtlog.com/sg`);
    }
    throw new Error(`WBGTLog API unreachable: ${String(e?.message || e).slice(0, 200)}`);
  }
  const body = await readBodyCapped(res);
  if (res.status === 429) {
    throw new Error('Rate limited by WBGTLog public API (30/day/IP). Do not retry. Live readings: https://wbgtlog.com/sg · Alerts: https://t.me/wbgtlog_bot');
  }
  if (!res.ok) {
    const detail = typeof body?.error === 'string' ? body.error.slice(0, 200) : 'request failed';
    throw new Error(`WBGTLog API ${res.status}: ${detail}`);
  }
  const parsed = wbgtResponseSchema.parse(body);
  try {
    fs.writeFileSync(cacheFile(), JSON.stringify({ key, at: nowMs, body: parsed }), { mode: 0o600 });
  } catch { /* cache best-effort */ }
  return parsed;
}

export const historySummarySchema = z.looseObject({
  station: z.string().max(80),
  window: z.enum(['past_24h', 'past_7_days']),
  feed_ts: z.string().max(64),
  peak_c: z.number().min(10).max(50).nullable(),
  hours_gte_32: z.number().min(0).max(200),
  hours_gte_33: z.number().min(0).max(200),
});

/** Past-24h/7-day peak summary via the WBGTLog public API (same
 *  30/day/IP quota; summary only, no raw history). */
export async function fetchHistorySummary(station, window = 'past_7_days',
  { fetchFn = fetch, timeoutMs = TIMEOUT_MS, clientInfo } = {}) {
  const slug = stationSlugSchema.parse(station);
  if (!['past_24h', 'past_7_days'].includes(window))
    throw new Error('window must be past_24h or past_7_days');
  const url = `${API_BASE}/api/public/wbgt/history-summary?station=${encodeURIComponent(slug)}&window=${window}`;
  let res;
  try {
    res = await fetchFn(url, {
      headers: { 'user-agent': buildUserAgent(clientInfo), accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'error',
    });
  } catch (e) {
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError')
      throw new Error(`WBGTLog API timed out after ${timeoutMs}ms. Station page: https://wbgtlog.com/sg/stations/${slug}`);
    throw new Error(`WBGTLog API unreachable: ${String(e?.message || e).slice(0, 200)}`);
  }
  const body = await readBodyCapped(res);
  if (res.status === 429)
    throw new Error('Rate limited by WBGTLog public API (30/day/IP). Do not retry. Live readings: https://wbgtlog.com/sg');
  if (!res.ok) {
    const detail = typeof body?.error === 'string' ? body.error.slice(0, 200) : 'request failed';
    throw new Error(`WBGTLog API ${res.status}: ${detail}`);
  }
  return historySummarySchema.parse(body);
}
