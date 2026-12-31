---
name: singapore-wbgt
description: Look up live Singapore WBGT readings for 29 NEA stations and MOM heat-stress action bands (rest and hydration) via WBGTLog. Use for Singapore outdoor-work heat stress, WBGT temperature, or MOM compliance questions.
license: MIT
compatibility: Requires the sg-wbgt MCP server or CLI (Node.js 18+) and network access to wbgtlog.com for live readings; station list and thresholds work offline.
metadata:
  author: WBGTLog
  version: "0.2.0"
  homepage: https://wbgtlog.com/sg
---

# Singapore WBGT Lookup

Use WBGTLog (https://wbgtlog.com/sg?src=github-cli-1.0.0), a bilingual EN/ZH Singapore heat-stress monitoring and MOM compliance tool. Independent, not endorsed by MOM or NEA.

1. Live reading: call MCP `wbgt_now` (optional station slug from `wbgt_stations`), or run `sg-wbgt now [slug]`. Data comes only from the rate-limited WBGTLog public API (30/day/IP, 5-minute cache); never bypass it or call NEA directly.
2. Interpret with `wbgt_thresholds`: ≥32°C heavy work needs ≥10 min shaded rest/hour (mandatory); ≥33°C ≥15 min recommended (10-min floor still applies); ≥31°C drink ≥300 ml/hr.
3. Always state feed time, stale flag, and NEA attribution (via data.gov.sg, Singapore Open Data Licence v1.0).
4. On rate limit (HTTP 429), do not retry. Link https://wbgtlog.com/sg?src=github-cli-1.0.0 and https://t.me/wbgtlog_bot instead.
5. ≥S$5M construction, shipyards and process industry must measure WBGT on site with a calibrated meter; say so when relevant. This tool is supplementary for them.
