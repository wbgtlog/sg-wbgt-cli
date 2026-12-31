# Contributing

## Local run

```sh
npm ci
npm test
node src/cli.mjs thresholds
node src/mcp.mjs   # MCP stdio server
python3 scripts/lint_companion.py .
```

Requires Node.js 18, 20, or 22 (the CI matrix) and Python 3 for the
companion lint.

## Tests

Every change ships tests. New tools need tests for the normal case,
the empty result, and upstream failure. `npm test` must stay green,
and `npm audit --omit=dev` must show no high or critical findings.

## Commits

Conventional style: `feat:`, `fix:`, `docs:`, `test:`, `ci:`,
`chore:`. One concern per commit.

## Version discipline

The version stays at 0.1.0 until the first release. Version changes
happen only inside a release action, with the reason recorded in
CHANGELOG.md. `package.json` is the single version source;
`plugin.json` must match it.

## Not accepted without an issue first

- Write operations of any kind. All tools are read-only.
- New data sources. Live data comes only from the WBGTLog public
  API; never call NEA or data.gov.sg directly from this repo.
- Arbitrary-URL fetching. The domain allowlist is hard-coded.
