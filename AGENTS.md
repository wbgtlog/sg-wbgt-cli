# AGENTS.md

- Live data: only via `GET https://wbgtlog.com/api/public/wbgt`
  (30/day/IP). Never call NEA/data.gov.sg directly from this repo.
- Cache live responses 5 minutes; on HTTP 429, direct users to
  https://wbgtlog.com/sg and https://t.me/wbgtlog_bot.
- Offline data in `data/` (29 stations, MOM bands) is a summary;
  verify rules at mom.gov.sg before compliance decisions.
- WBGTLog is independent, not MOM/NEA endorsed. Attribute NEA via
  data.gov.sg (Singapore Open Data Licence v1.0).
- ≥S$5M construction, shipyards, process industry: on-site meter
  required; this tool is supplementary only.
- Site links in README/SKILL carry UTM attribution
  (`utm_source=github&utm_medium=referral&utm_campaign=sg_wbgt_mcp`);
  legacy `?src=github-*` must not ship (site counts UTM as the
  `github-mcp` channel). Enforced by test/attribution.test.mjs.
