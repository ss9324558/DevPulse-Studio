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
| Parts 0–2 installation, backend and mock orchestration | Implemented and verified in process | Clean offline installation, 22 passing Vitest tests, passing Vite production build |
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

### 2026-12-13 21:45 IST — Part 0 continuation

- `npm install --cache /tmp/devpulse-npm-cache --no-audit --no-fund --fetch-retries=0 --fetch-timeout=15000` failed with `ENOTFOUND registry.npmjs.org`. This directly confirms a DNS failure, replacing the earlier timeout-based inference.
- `npm install --offline --ignore-scripts --no-audit --no-fund --fetch-retries=0` failed with `ENOTCACHED` for `concurrently` registry metadata. Cached archives alone did not resolve the workspace dependency graph.
- `npm test` was attempted and failed with exit 127 because `vitest` is unavailable.
- `npm run build` was attempted and failed with exit 127 because `vite` is unavailable.
- `node --check` passed for the three existing server source files. Manifest parsing passed for all three package manifests.
- Inline Node assertions passed for both mock analyzers, including response identity, repeatability, nonempty sections and unsupported-module handling. These checks do not verify HTTP routes or browser behavior.
- Node module resolution confirmed that Express, CORS, dotenv, express-rate-limit, Supertest, Vitest and Vite are unavailable in the project.
- `git check-ignore .env` confirmed the environment file is ignored. `git ls-files --error-unmatch .env` confirmed it is untracked. Credential values were not read during this continuation.
- Both `git diff --check` and `git diff --cached --check` passed before this documentation update.
- Part 0 remains blocked. No later part is marked verified. `docs/build-progress.md` records the existing scaffold and the sequential acceptance checks.

- Live Gemini/Groq adapters have not been implemented and live analysis returns structured `503 UPSTREAM_ERROR` responses.
- The local MCP files are safe templates. Enabling codegraph requires the exact official server package and its documented command.
- The existing ignored `.env` contains a provider credential. It must be revoked or rotated before any live-provider use and must remain untracked.

### 2026-12-13 21:54 IST — cache recovery and Parts 1–2

The prior installation blocker was resolved using locally available archives. Registry DNS is still unavailable. The cache and lockfile now support reproducible offline installation in this workspace.

| Command or check | Observed result |
| --- | --- |
| `node scripts/restore-npm-cache.cjs /home/suraj-singh/.npm` | Restored 221 archives with integrity verification and 197 reconstructed metadata entries into the ignored project cache |
| `npm install --offline --no-audit --no-fund` | Resolved dependencies but failed during esbuild's synchronous executable check with `EPERM` |
| `npm install --offline --ignore-scripts --no-audit --no-fund` | Installed successfully |
| `npm ci --offline --ignore-scripts --no-audit --no-fund` | Clean reinstall succeeded, adding 195 packages |
| `npm run verify` | 22 tests passed across three files, followed by a passing Vite production build |
| `npm ls --depth=0` | All declared direct dependencies resolved, including React 18.3.1, Vite 6.4.6, Express 4.22.3, express-rate-limit 8.2.1 and Vitest 4.1.10 |
| `npm cache verify` | Verified 418 content entries, 40,219,575 bytes |

Part 1 now validates environment settings, loads server/root environment files consistently, returns structured rate-limit errors, applies quotas only to API requests, rejects disallowed browser origins and covers malformed/oversized JSON. Part 2 centralizes analyzer validation, validates provider headers, enforces input limits, preserves deterministic mock behavior and returns `503` for unavailable live adapters.

The initial TCP test run failed with `listen EPERM`. The passing tests use actual Express middleware and Node HTTP request/response objects in process, including body parsing, CORS and rate limiting. They do not verify TCP or browser execution. `DEVPULSE_TEST_TRANSPORT=http npm test` provides an optional transport check on a host that permits listeners. A test confirms no upstream fetch occurs in mock mode even when BYOK is supplied.

Supertest and Vitest 2 archives were unavailable. The test setup now uses cached Vitest 4 and Node HTTP objects, and express-rate-limit was updated to the cached 8.2.1 version. React/Vite and its React plugin were retained. These implementation choices are documented in `docs/npm-cache.md`. Security advisory checks remain unrun because registry access is unavailable.

The cache bootstrap reads the existing user cache without modifying it. Metadata is reconstructed locally from verified package manifests and is not presented as a fresh registry response. Global npm settings and the ignored `.env` were not changed. No external service, live AI call or MCP installation was performed.
