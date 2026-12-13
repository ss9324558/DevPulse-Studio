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
- **Current scope:** All five module interfaces, mock analyzer workflows, public GitHub fetcher, temporary mock endpoints, transfers and exports.
- **Runtime:** Node.js 24 LTS, npm 11, React 18, Vite, Express and Vitest. Client tests use jsdom and Testing Library. Route tests use Node HTTP objects.
- **Safety default:** `USE_MOCK_AI=true` avoids external provider calls during local demos and tests.
- **MCP/codegraph:** local templates are present, but no external codegraph server is enabled because no official package was selected.

## Milestone log

| Milestone                                              | Status                                                                      | Evidence                                                                           |
| ------------------------------------------------------ | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Architecture and contracts                             | Updated to the implemented APIs                                             | `AGENTS.md`, `AGENT.md`, `DESIGN.md` and source                                    |
| Parts 0–2 installation, backend and mock orchestration | Implemented and verified in process                                         | Clean offline installation, 22 passing Vitest tests, passing Vite production build |
| Parts 3–11 features and UI                             | Implemented with documented offline substitutions, automated checks passing | 92 tests across nine files and a passing production build                          |
| Local MCP/codegraph configuration                      | Implemented as inactive templates                                           | `config/codex.toml`, `config/mcp.toml.example`, `docs/mcp-local.md`                |
| Part 12 local import map and project workflows         | Implemented and checked                                                     | `npm run codegraph` generated 28 nodes, 39 imports and zero unresolved imports     |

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

| Command or check                                              | Observed result                                                                                                                           |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `node scripts/restore-npm-cache.cjs /home/suraj-singh/.npm`   | Restored 221 archives with integrity verification and 197 reconstructed metadata entries into the ignored project cache                   |
| `npm install --offline --no-audit --no-fund`                  | Resolved dependencies but failed during esbuild's synchronous executable check with `EPERM`                                               |
| `npm install --offline --ignore-scripts --no-audit --no-fund` | Installed successfully                                                                                                                    |
| `npm ci --offline --ignore-scripts --no-audit --no-fund`      | Clean reinstall succeeded, adding 195 packages                                                                                            |
| `npm run verify`                                              | 22 tests passed across three files, followed by a passing Vite production build                                                           |
| `npm ls --depth=0`                                            | All declared direct dependencies resolved, including React 18.3.1, Vite 6.4.6, Express 4.22.3, express-rate-limit 8.2.1 and Vitest 4.1.10 |
| `npm cache verify`                                            | Verified 418 content entries, 40,219,575 bytes                                                                                            |

Part 1 now validates environment settings, loads server/root environment files consistently, returns structured rate-limit errors, applies quotas only to API requests, rejects disallowed browser origins and covers malformed/oversized JSON. Part 2 centralizes analyzer validation, validates provider headers, enforces input limits, preserves deterministic mock behavior and returns `503` for unavailable live adapters.

The initial TCP test run failed with `listen EPERM`. The passing tests use actual Express middleware and Node HTTP request/response objects in process, including body parsing, CORS and rate limiting. They do not verify TCP or browser execution. `DEVPULSE_TEST_TRANSPORT=http npm test` provides an optional transport check on a host that permits listeners. A test confirms no upstream fetch occurs in mock mode even when BYOK is supplied.

Supertest and Vitest 2 archives were unavailable. The test setup now uses cached Vitest 4 and Node HTTP objects, and express-rate-limit was updated to the cached 8.2.1 version. React/Vite and its React plugin were retained. These implementation choices are documented in `docs/npm-cache.md`. Security advisory checks remain unrun because registry access is unavailable.

The cache bootstrap reads the existing user cache without modifying it. Metadata is reconstructed locally from verified package manifests and is not presented as a fresh registry response. Global npm settings and the ignored `.env` were not changed. No external service, live AI call or MCP installation was performed.

### 2026-12-13 22:11 IST — remaining parts

| Part | Implemented behavior                                                                                                                        | Observed verification                                                                                         |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 3    | Shared inputs/results, per-module drafts, health state, retries, loading/error states and cancellation                                      | DOM tests navigate, preserve input, reject late results and retry health                                      |
| 4    | Auditor patterns for literal credentials, dynamic evaluation, SQL interpolation, shell injection and HTML sinks                             | Pattern fixtures and safe environment-lookup regression pass                                                  |
| 5    | Timeout, connection, DNS, missing-value and generic log diagnoses with real patch template payloads                                         | Fixtures cover each category and nonempty transfer payloads                                                   |
| 6    | Log-to-auditor and repo-to-auditor transfers with explicit replacement of existing edits                                                    | Reducer and DOM handoff tests pass                                                                            |
| 7    | Public-only GitHub API calls, fixed hostname, redirect rejection, URL/path validation, bounded streams, tree and UTF-8 file caps            | Injected upstream route tests pass. No live GitHub request was verified                                       |
| 8    | Repository samples, documentation drafts and generated Mermaid source with bounded SVG preview                                              | Sample file handoff and diagram/error-boundary DOM tests pass                                                 |
| 9    | Required resume/JD inputs, recognized keyword overlap and honest bullet templates                                                           | Known overlap, missing-JD and unrecognized-vocabulary checks pass                                             |
| 10   | Temporary endpoint registration, native generated data, contract validation, method/status simulation, TTL/deletion/capacity and hit counts | Route/store tests including 20 concurrent calls and deletion during delay pass                                |
| 11   | Markdown downloads, clipboard, browser print action, responsive/print CSS and settings focus behavior                                       | Download URL cleanup, copy and print-action tests pass. PDF appearance and real browser layout are unverified |
| 12   | Root AGENTS entrypoint, local static import artifacts, workflow docs and inactive external MCP templates                                    | Local import map reports zero unresolved imports                                                              |

The first expanded test run found an incorrect keyword overlap because `Node.js` also matched the standalone `js` abbreviation. The matcher was corrected and a dedicated regression test now passes.

The completed verification sequence ran `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm run verify`, `npm run codegraph` and `npm cache verify`. The clean install added 244 packages. All 92 tests in nine files passed. Vite transformed 41 modules and built a 167.38 kB JavaScript bundle (54.44 kB gzip). The import map contained 28 nodes and 39 local imports with none unresolved. Cache verification checked 517 entries totaling 46,628,226 bytes. Generated cache and build artifacts remain ignored.

Mermaid.js and Faker archives were absent from the available cache. Native crypto-based generators replace Faker for the supported flat schema. A local SVG renderer supports the generated Mermaid LR/TD node/edge subset and preserves unsupported source through an error boundary. It does not implement full Mermaid syntax. These are implementation substitutions, not verified installations of those libraries. React/Vite are retained and the interface uses plain CSS.

Remaining external checks are real-browser execution and PDF layout, live public GitHub traffic, security advisory data, live Gemini/Groq adapters and external MCP servers. No publishing or deployment occurred. The organizer's official evidence template and submission rubric have not been verified, so this repository does not claim event submission compliance. The evidence filename follows the user's requested lowercase convention.

Final static checks parsed both local TOML templates successfully, passed JavaScript syntax checks for the new server services and graph script, and passed both working-tree and staged `git diff --check`. A targeted credential-pattern scan of source and documentation found no matching provider keys. Git confirmed that `.env`, `.npm-cache`, `node_modules`, `client/dist` and `.cache` remain ignored.

### 2026-12-13 22:20 IST — consistent code formatting

Installed cached Prettier 3.9.6 as a root development dependency. Added `.prettierrc.json`, `.prettierignore`, `.editorconfig`, `npm run format` and `npm run format:check`. The style uses two-space indentation, single-quoted JavaScript strings, no optional semicolons, trailing commas and a 100-column target. Formatted supported source, test, script, style, JSON, HTML and documentation files. Dependency caches, generated artifacts, environment files and the generated lockfile are excluded from formatter writes.

`node scripts/restore-npm-cache.cjs /home/suraj-singh/.npm` restored 274 verified archives and 245 metadata entries. `npm install --offline --ignore-scripts --no-audit --no-fund` installed the formatter successfully. `npm run format` completed, and `npm run format:check` reported that all matched files follow the configuration. `npm run verify` passed all 92 tests across nine files and built all 41 Vite modules. `npm run codegraph` again reported 28 nodes, 39 local imports and zero unresolved imports. Both working-tree and staged `git diff --check` passed. No application features were intentionally changed in this formatting pass.
