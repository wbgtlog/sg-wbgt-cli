# Changelog

All notable changes to this project are documented here. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- CLI (`now`, `stations`, `thresholds`) reading live Singapore WBGT
  through the rate-limited WBGTLog public API, with offline station
  list and MOM heat-stress action bands.
- MCP stdio server (`wbgt_now`, `wbgt_stations`, `wbgt_thresholds`)
  on the official `@modelcontextprotocol/sdk`, read-only.
- Agent Plugin packaging (`plugin.json`, `mcp.json`) and Agent Skill
  (`skills/singapore-wbgt/SKILL.md`).

### Security

- Live data only via the WBGTLog public API allowlist; timeout,
  response size cap, schema validation, no credentials, no retry on
  rate limiting.
