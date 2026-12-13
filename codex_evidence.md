# codex_evidence.md — DevPulse Studio Build Evidence

This file is the factual build log for the GeeksforGeeks Codex project. It records observed work, commands, results, and limitations. Planned work is never recorded as verified work.

## Evidence rules

- Record the exact command and a concise observed result.
- Distinguish observed results from design claims or historical reports.
- Record failures, skipped checks, and unavailable integrations with their reasons.
- Do not include credentials, tokens, full logs, or unnecessary personal information.
- Update this file after a milestone has actually been implemented and checked.
- Run `git diff --check` after updating evidence.

## Project baseline

- **Product:** DevPulse Studio, a developer-focused workspace.
- **Current scope:** Phase 1 MVP with Code Auditor and Log Analyzer.
- **Runtime:** Node.js 24 LTS, npm 11, React 18, Vite, Express, Vitest, and Supertest.
- **Safety default:** `USE_MOCK_AI=true` avoids external provider calls during local demos and tests.
- **MCP/codegraph:** local templates are present, but no external codegraph server is enabled because no official package was selected.

## Milestone log

| Milestone | Status | Evidence |
| --- | --- | --- |
| Architecture and contracts | Implemented, pending verification | `AGENT.md`, `DESIGN.md`, and the Phase 1 source tree |
| Phase 1 API and mock AI | Implemented, pending verification | `server/src/` and `server/tests/` |
| Phase 1 developer UI | Implemented, pending verification | `client/src/` |
| Local MCP/codegraph configuration | Implemented as inactive templates | `config/codex.toml`, `config/mcp.toml.example`, `docs/mcp-local.md` |

## Verification entries

### 2026-12-13 21:33 IST — local static checks

- `node --check server/src/app.js` — passed.
- `node --check server/src/index.js` — passed.
- `node --check server/src/services/mockAi.js` — passed.
- Direct `mockAi.js` analyzer smoke check — passed for a credential-like input.
- JSON parsing for `package.json`, `client/package.json`, and `server/package.json` — passed.
- `git diff --check` — passed.
- Secret scan excluding the ignored local `.env` — no credentials found in repository files.

### 2026-12-13 21:32–21:34 IST — dependency and runtime checks

- `npm install --no-audit --no-fund` — unavailable. The sandbox could not reach the npm registry and produced no `node_modules` tree.
- `npm install --offline --no-audit --no-fund` — unavailable. The required `concurrently` package metadata was not cached.
- `npm test` and `npm run build` — not run because dependencies could not be installed.
- Plugin directory search for a codegraph/developer MCP — no matching codegraph server was returned, so no server was installed or enabled.

The next verification pass, after network access or a populated npm cache is available, must run:

```text
npm install
npm test
npm run build
git diff --check
```

The results of those commands, including any failures or skipped checks, will be appended here without credentials or full command output.

## Known limitations

- Live Gemini/Groq execution is intentionally unavailable in the MVP until a provider contract and secret-management review are completed.
- The local MCP files are safe templates. Enabling codegraph requires the exact official server package and its documented command.
- The existing ignored `.env` contains a provider credential. It must be revoked or rotated before any live-provider use and must remain untracked.
