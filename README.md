# sg-wbgt-cli

Singapore WBGT (Wet Bulb Globe Temperature) live readings and MOM
heat-stress action bands, for outdoor workplaces. Bilingual data
(EN/ZH labels). Independent tool, not certified or endorsed by MOM
or NEA. Data: National Environment Agency (NEA), Singapore, via
data.gov.sg, Singapore Open Data Licence v1.0.

Live queries go through the rate-limited WBGTLog public API
(`GET https://wbgtlog.com/api/public/wbgt`, 30 requests/day/IP,
5-minute local cache). There is no direct NEA bypass. When the
limit is reached, use https://wbgtlog.com/sg?src=github-cli-1.0.0 or the Telegram bot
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
{ "mcpServers": { "sg-wbgt": { "command": "npx", "args": ["-y", "@wbgtlog/sg-wbgt-cli", "sg-wbgt-mcp"] } } }
```

Tools: `wbgt_now` (live, optional station slug), `wbgt_stations`
(offline), `wbgt_thresholds` (offline).

## Boundary

Workplaces permitted to reference the nearest NEA station may use
these readings. Construction sites ≥S$5M, shipyards and the process
industry must measure WBGT on site with a calibrated meter;
WBGTLog is a supplementary reference only for them. Free templates
and audit reports: https://wbgtlog.com/sg/templates?src=github-cli-1.0.0
