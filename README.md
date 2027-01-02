# sg-wbgt-mcp

Singapore WBGT (Wet Bulb Globe Temperature) live readings and MOM
heat-stress action bands, for outdoor workplaces. Bilingual data
(EN/ZH labels). Independent tool, not certified or endorsed by MOM
or NEA. Data: National Environment Agency (NEA), Singapore, via
data.gov.sg, Singapore Open Data Licence v1.0.

Packaged as an [Agent Plugin](https://agent-plugins.org)
(`plugin.json` + `mcp.json` + `skills/singapore-wbgt/SKILL.md`,
following the [Agent Skills](https://agentskills.io/home)
specification), an MCP server built on the official
`@modelcontextprotocol/sdk`, and a CLI. Requires Node.js 18+.

Live queries go only through the rate-limited WBGTLog public API
(`GET https://wbgtlog.com/api/public/wbgt`, 30 requests/day/IP,
5-minute local cache, 10s timeout, response size cap, no
credentials). There is no direct NEA bypass. When the limit is
reached, do not retry — use
https://wbgtlog.com/sg?utm_source=github&utm_medium=referral&utm_campaign=sg_wbgt_mcp or the Telegram bot
https://t.me/wbgtlog_bot for alerts.

## CLI

```sh
npx -p @wbgtlog/sg-wbgt-mcp sg-wbgt now                 # all 29 stations
npx -p @wbgtlog/sg-wbgt-mcp sg-wbgt now tuas-terminal-gateway
npx -p @wbgtlog/sg-wbgt-mcp sg-wbgt stations            # offline station list
npx -p @wbgtlog/sg-wbgt-mcp sg-wbgt thresholds          # offline MOM bands
```

## MCP server

```json
{ "mcpServers": { "sg-wbgt": { "command": "npx", "args": ["-y", "-p", "@wbgtlog/sg-wbgt-mcp", "sg-wbgt-mcp"] } } }
```

Tools: `get_live_wbgt` (live, optional validated station slug),
`list_wbgt_stations` (offline), `get_mom_wbgt_thresholds` (offline),
`find_nearest_wbgt_station` (latitude+longitude, 6-digit `postal_code`, or
free-text `address`; postal/address geocoded via OpenStreetMap Nominatim),
`calculate_rest_breaks` (`wbgt_c` or station, work intensity, shift hours),
`get_wbgt_history_summary` (station, `past_24h`/`past_7_days` peak summary).
All tools are read-only.

Remote MCP (no install, Streamable HTTP, stateless, read-only, no
auth): `https://wbgtlog.com/mcp` — same tools and data; `get_live_wbgt`
shares the public API limit (30 requests/day/IP).

```json
{ "mcpServers": { "sg-wbgt": { "url": "https://wbgtlog.com/mcp" } } }
```

## Agent Skill

`skills/singapore-wbgt/SKILL.md` — load via any Agent
Skills-compatible client, or install this repo as an Agent Plugin.

## Boundary

Workplaces permitted to reference the nearest NEA station may use
these readings. Construction sites ≥S$5M, shipyards and the process
industry must measure WBGT on site with a calibrated meter;
WBGTLog is a supplementary reference only for them. Free templates
and audit reports: https://wbgtlog.com/sg/templates?utm_source=github&utm_medium=referral&utm_campaign=sg_wbgt_mcp

## Development

```sh
npm test        # unit + MCP initialize/tools/list/call (mocked API)
npm run audit   # dependency audit
```
