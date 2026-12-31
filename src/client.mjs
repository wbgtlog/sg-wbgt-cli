// Live queries go ONLY through the WBGTLog public API (rate-limited).
// No direct NEA/data.gov.sg bypass. Responses are cached locally for
// 5 minutes so repeated CLI/MCP calls do not burn the daily quota.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const API_BASE = process.env.WBGTLOG_API_BASE || 'https://wbgtlog.com';
export const CACHE_TTL_MS = 5 * 60_000;
const cacheFile = () => process.env.WBGTLOG_CACHE_FILE
  || path.join(os.tmpdir(), 'sg-wbgt-cli-cache.json');

export async function fetchWbgt(station, { fetchFn = fetch, nowMs = Date.now() } = {}) {
  const key = station || 'all';
  try {
    const cached = JSON.parse(fs.readFileSync(cacheFile(), 'utf8'));
    if (cached.key === key && nowMs - cached.at < CACHE_TTL_MS) return cached.body;
  } catch { /* no cache */ }
  const url = `${API_BASE}/api/public/wbgt${station ? `?station=${encodeURIComponent(station)}` : ''}`;
  const res = await fetchFn(url, { headers: { 'user-agent': 'sg-wbgt-cli/0.1.0' } });
  const body = await res.json().catch(() => ({}));
  if (res.status === 429) {
    throw new Error(`Rate limited by WBGTLog public API. Live readings: https://wbgtlog.com/sg · Alerts: https://t.me/wbgtlog_bot`);
  }
  if (!res.ok) throw new Error(`WBGTLog API ${res.status}: ${body.error || 'request failed'}`);
  try { fs.writeFileSync(cacheFile(), JSON.stringify({ key, at: nowMs, body })); } catch { /* cache best-effort */ }
  return body;
}
