# sg-wbgt-cli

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
https://wbgtlog.com/sg?src=github-cli-1.0.0 or the Telegram bot
https://t.me/wbgtlog_bot for alerts.

## CLI

```sh
npx @wbgtlog/sg-wbgt-cli now                 # all 29 stations
npx @wbgtlog/sg-wbgt-cli now tuas-terminal-gateway
npx @wbgtlog/sg-wbgt-cli stations            # offline station list
npx @wbgtlog/sg-wbgt-cli thresholds          # offline MOM bands
```

## MCP server

```json
{ "mcpServers": { "sg-wbgt": { "command": "npx", "args": ["-y", "-p", "@wbgtlog/sg-wbgt-cli", "sg-wbgt-mcp"] } } }
```

Tools: `wbgt_now` (live, optional validated station slug),
`wbgt_stations` (offline), `wbgt_thresholds` (offline). All tools
are read-only.

## Agent Skill

`skills/singapore-wbgt/SKILL.md` — load via any Agent
Skills-compatible client, or install this repo as an Agent Plugin.

## Boundary

Workplaces permitted to reference the nearest NEA station may use
these readings. Construction sites ≥S$5M, shipyards and the process
industry must measure WBGT on site with a calibrated meter;
WBGTLog is a supplementary reference only for them. Free templates
and audit reports: https://wbgtlog.com/sg/templates?src=github-cli-1.0.0

## Development

```sh
npm test        # unit + MCP initialize/tools/list/call (mocked API)
npm run audit   # dependency audit
```
