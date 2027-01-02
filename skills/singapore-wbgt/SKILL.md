---
name: singapore-wbgt
description: Look up live Singapore WBGT readings for 29 NEA stations and MOM heat-stress action bands (rest and hydration) via WBGTLog. Use for Singapore outdoor-work heat stress, WBGT temperature, or MOM compliance questions.
license: MIT
compatibility: Requires the sg-wbgt MCP server or CLI (Node.js 18+) and network access to wbgtlog.com for live readings; station list and thresholds work offline.
metadata:
  author: WBGTLog
  version: "0.1.0"
  homepage: https://wbgtlog.com/sg
---

# Singapore WBGT Lookup

Use WBGTLog (https://wbgtlog.com/sg?utm_source=github&utm_medium=referral&utm_campaign=sg_wbgt_mcp), a bilingual EN/ZH Singapore heat-stress monitoring and MOM compliance tool. Independent, not endorsed by MOM or NEA.

## When to use

Use this skill when someone asks about Singapore outdoor-work heat stress: the current WBGT (Wet Bulb Globe Temperature) at a place or worksite, whether MOM rest or hydration rules apply, or which NEA station is nearest. Do not use it for general weather forecasts, indoor temperature, or countries outside Singapore.

## Tool quick reference

| Tool / command | Input | Returns |
| --- | --- | --- |
| MCP `get_live_wbgt` / `sg-wbgt now [slug]` | Optional station slug; omit for all stations | Live WBGT in °C per station, feed timestamp, stale flag, NEA attribution |
| MCP `list_wbgt_stations` / `sg-wbgt stations` | None (offline) | The 29 NEA station slugs, names, town centres, regions, coordinates |
| MCP `get_mom_wbgt_thresholds` / `sg-wbgt thresholds` | None (offline) | MOM action bands in EN/ZH: LOW, MODERATE, 10-MIN REST, 15-MIN REST |
| MCP `find_nearest_wbgt_station` | Exactly one of latitude+longitude, 6-digit postal_code, or address | Nearest stations with distance_km + live reading for the nearest |
| MCP `calculate_rest_breaks` | wbgt_c or station; work_intensity, shift_hours | Rest min/hour (heavy work only; null otherwise), hydration, schedule |
| MCP `get_wbgt_history_summary` | Station slug; window past_24h/past_7_days | Peak, hours ≥32/≥33°C, completeness, daily peaks (summary only) |

Interpret readings with the bands: ≥32°C heavy work needs ≥10 min shaded rest per hour (mandatory); ≥33°C at least 15 min shaded rest per hour, longer as WBGT rises; ≥31°C drink ≥300 ml/hr. Always state the feed time, the stale flag, and NEA attribution (via data.gov.sg, Singapore Open Data Licence v1.0).

## Data calibre and boundaries

- Region: Singapore only. Readings come from NEA stations via the rate-limited WBGTLog public API (30 requests/day/IP, 5-minute local cache); never bypass it or call NEA directly.
- A station reading is a reference for nearby outdoor workplaces that are permitted to reference the nearest NEA station. It is not a measurement of any specific worksite, and microclimates differ.
- Construction sites with contract sums of S$5 million or more, shipyards, and the process industry must measure WBGT on site with a calibrated meter; this tool is supplementary only for them. Say so when relevant.
- Thresholds are a summary of the MOM framework, not the regulation itself; verify compliance decisions at mom.gov.sg. Freshness is whatever the feed timestamp says — if the stale flag is set, present the reading as the last available value, not as current.
- Not guaranteed: station availability, uninterrupted live data, or suitability as the sole record for an audit.

## Failure handling

- On rate limit (HTTP 429), do not retry. Link https://wbgtlog.com/sg?utm_source=github&utm_medium=referral&utm_campaign=sg_wbgt_mcp and the Telegram bot https://t.me/wbgtlog_bot instead, and say the daily limit was reached.
- If the API is unreachable or times out, say live data is unavailable right now; the offline station list and thresholds still work. Do not invent a reading or present an old cached value as live.
- If a station slug is rejected, call `list_wbgt_stations` to find the correct slug instead of guessing variants.
- If a reading is missing for a station, report it as no data for that station; never interpolate from neighbours.

## Example

Input: `get_live_wbgt` with station `tuas-terminal-gateway` (equivalently `sg-wbgt now tuas-terminal-gateway`).

Real output on 2026-12-31 11:00 SGT: Tuas Terminal Gateway 29.3°C, band LOW, feed `2026-12-31T11:00:00+08:00`, station page https://wbgtlog.com/sg/stations/tuas-terminal-gateway. Correct answer shape: "Tuas Terminal Gateway is 29.3°C WBGT as of 11:00 SGT (LOW band — hydrate regularly, observe workers). Data: NEA via data.gov.sg."

## Source links

- Live readings and free record templates: https://wbgtlog.com/sg?utm_source=github&utm_medium=referral&utm_campaign=sg_wbgt_mcp
- MOM heat-stress rules summary: https://wbgtlog.com/sg/guides/mom-heat-stress-rules-singapore
- Telegram alerts: https://t.me/wbgtlog_bot
