# Security

## Reporting

Report vulnerabilities to hello@wbgtlog.com. Please include steps to
reproduce and the affected version. Do not open a public issue for
security reports.

## Supported versions

The latest released version is supported. Before the first release,
the `main` branch at version 0.1.0 is the supported line.

## Design

- Read-only: every CLI command and MCP tool only reads. There are no
  write operations.
- No secrets: the package needs no credentials, tokens, or API keys,
  and none are stored in this repository.
- Single data source: live readings come only from the WBGTLog
  public API allowlist. Inputs are schema-validated, responses are
  size-capped and validated, requests time out, and rate-limit
  responses are surfaced without retry.
