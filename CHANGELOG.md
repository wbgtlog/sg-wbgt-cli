# Changelog

All notable changes to this project are documented here. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- Tool names are verb_noun (`get_live_wbgt`, `list_wbgt_stations`,
  `get_mom_wbgt_thresholds`) with output schemas, structuredContent
  and full annotations; remote MCP at https://wbgtlog.com/mcp
  (Streamable HTTP, stateless) serves the same tools.

### Added

- CLI (`now`, `stations`, `thresholds`) reading live Singapore WBGT
  through the rate-limited WBGTLog public API, with offline station
  list and MOM heat-stress action bands.
- MCP stdio server (`get_live_wbgt`, `list_wbgt_stations`, `get_mom_wbgt_thresholds`)
  on the official `@modelcontextprotocol/sdk`, read-only.
- Agent Plugin packaging (`plugin.json`, `mcp.json`) and Agent Skill
  (`skills/singapore-wbgt/SKILL.md`).

### Changed

- Package and repository renamed to `sg-wbgt-mcp`
  (`@wbgtlog/sg-wbgt-mcp`); CLI commands run via
  `npx -p @wbgtlog/sg-wbgt-mcp sg-wbgt …`.

### Security

- Live data only via the WBGTLog public API allowlist; timeout,
  response size cap, schema validation, no credentials, no retry on
  rate limiting.
