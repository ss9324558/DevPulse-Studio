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
- **Current scope:** Seven tools including API Compatibility, Change Impact, four mock analyzer workflows and API Mocker. The workspace includes GitHub fetching, handoffs and exports.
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

### 2026-12-14 — logic and scaling review

- `npm run verify` passed 92 tests in nine files and the Vite production build (41 modules). `npm run format:check` passed.
- An inline `node --input-type=module` check used the existing in-process HTTP helper. A mock with 100 rows and 40 UUID fields registered with 201 and returned its generated array with 200. Posting that array with its endpoint ID to validation produced a 195,265-byte JSON body and returned 413 INVALID_INPUT.
- An isolated React server-render check of `RepoPanel` rendered an empty tree successfully. An object in place of the tree and an array containing a null entry each threw during render. This check used the actual component with its network and sample imports stubbed.
- The next iteration in `docs/build-progress.md` lists proposed fixes, regression checks and load measurements. This review measured no production latency or throughput.

### 2026-12-14 — reliability fixes and scaling checks

- `npm test` reproduced the README editor crash in the new regression test before the fix. The next run passed 93 tests. Adding the mock contract checks exposed two oversized registrations and a stale verdict. After the fixes all 96 tests passed, including a 102,400-byte validation round trip with a long key, Unicode, escaped quotes and UUIDs.
- `npm run verify` passed 101 tests in ten files and built 43 Vite modules. Tests covered combined deadlines and cancellation, navigation, retry, live analysis availability and expiry after an in-flight delay. Five simultaneous file reads used six injected upstream requests, one for metadata and five for content. The next batch checked visibility again.
- `npm run codegraph` reported 30 nodes, 44 local imports and zero unresolved imports.
- An inline Node check timed 20,000 single-field validations after 2,000 warmups for each registry size. At 1, 50 and 100 entries the observed means were 1.40, 4.42 and 9.18 microseconds before changing lookup and field handling, then 1.64, 1.17 and 0.94 microseconds. Reads now check one endpoint's expiry. Registration still scans the bounded map. The store reuses field definitions across rows.

#### Local generation benchmark

`npm run benchmark:mock` ran before the store changes, after the lookup and field changes, and after simplifying row generation. Each run exercised 1, 50 and 100 active endpoints, 1 and 20 callers, delays of 0 and 5 ms, and three schemas. Each case targeted one endpoint and checked all 100 hit numbers plus validation of the final response. All 3,600 calls in the final run completed with exact hit counts and zero unexpected errors. Process heap after endpoint removal and garbage collection ranged from 4.73 to 4.95 MiB.

The table shows the final run at 100 endpoints with 20 callers. Times cover store invocation including the delay. HTTP, JSON serialization, validation and the rate limiter are outside the timed section.

| Schema                  | Delay (ms) | p50 (ms) | p95 (ms) | Calls/s | Heap after cleanup (MiB) |
| ----------------------- | ---------: | -------: | -------: | ------: | -----------------------: |
| Sample users            |          0 |     1.65 |     2.23 |  10,913 |                     4.87 |
| Sample users            |          5 |     5.23 |     6.16 |   3,187 |                     4.87 |
| 100 rows × 50 numbers   |          0 |    25.63 |    35.51 |     686 |                     4.89 |
| 100 rows × 50 numbers   |          5 |    36.18 |    45.04 |     536 |                     4.91 |
| 100 KiB validation body |          0 |     3.45 |     9.77 |   3,690 |                     4.94 |
| 100 KiB validation body |          5 |     7.14 |    10.39 |   2,531 |                     4.94 |

Timings varied across runs. For 100 rows × 50 numbers, 100 endpoints, 20 callers and zero configured delay, p95 was 28.12, 53.95 and 35.51 ms respectively. A consistent end-to-end speedup and production capacity remain unverified.

#### Demo rehearsal and environment limits

- `DEVPULSE_TEST_TRANSPORT=http npm test` passed 42 tests and failed 59 at local listener startup with `listen EPERM`. Chrome failed to start under the workspace socket restrictions. Headless Firefox exited with signal 11. Browser rendering and printed PDF appearance remain unverified.
- An inline `node --input-type=module` rehearsal loaded the Vite production bundle in jsdom and routed fetch calls through the Express test helper. The first attempt queried the settings dialog before React rendered it. After waiting for UI updates, the rehearsal passed keyboard focus wrapping and restoration, both handoffs, analysis, README filename and Markdown contents, print dispatch, resume matching, and registration, generation, validation, mismatch reporting and deletion for a 5,000-value response.

### 2026-12-14 — developer workflow assessment

Two inline `node --input-type=module` checks used the existing Express request helper with local fixtures. The generated users array passed validation. Removing one email and changing another user's role to an unsupported value produced mismatches at `$[1].email` and `$[2].role`.

The current flat array contract required wrapping the actual health and mock registration responses in one-element arrays. The schema could not represent the nested `sections` in a log analysis response. With the previous health fields as the expected schema, strict validation flagged the newly added `analysisAvailable` field as extra. A separate simulated change of `mockMode` from boolean to string produced a type mismatch.

The log analyzer returned the same missing-value patch template for the observed listener permission error and the README tree filter error. These are local workflow checks. Developer adoption and time saved have yet to be measured.

### 2026-12-14 — API compatibility and dependency impact

- `npm run verify` passed **161 tests in 12 files** and built 49 Vite modules. The JavaScript bundle was 185.65 kB (60.27 kB gzip). The suite includes 50 synthetic response pairs across ten domains. Required removals, changed types and missing fields beyond the first array element were identified. Added fields, reordered keys and changes in record count passed. These fixtures establish behavior on the tested shapes.
- The exported Node regression test ran with a compatible and an incompatible response. Initial checks encountered `spawnSync EPERM` and missing child output in this sandbox. Asynchronous execution with a TAP report and Node test isolation disabled for the test harness verified exit codes 0 and 1 and the expected type-change diagnostic.
- `npm run benchmark:compatibility` compared two 1 MiB JSON texts with 12,000 synthetic orders each, padded to size with whitespace. All ten runs caught both changes. Median time was 59.11 ms and maximum time was 93.83 ms for local Node parsing, inference and comparison. Browser rendering is outside this measurement.
- An inline Node check registered the previous health response shape as an example. The current health object passed with the additional availability field. Changing `mockMode` to a string returned a type mismatch at `$.mockMode`. The route tests also used a nested log analysis result without an array wrapper.
- `npm run codegraph -- client/src` reported 12 imports outside the selected source directory. `npm run codegraph -- .` covered the whole workspace with 53 nodes, 87 imports and zero unresolved. `npm run codegraph` restored the application map with 35 nodes, 55 imports and zero unresolved. Tests checked cycles, shared importers and an iterative 10,000-node traversal.
- An inline Node rehearsal loaded the production client in jsdom, routed requests through the Express test helper and inspected the three comparison downloads. The sample reported three potential breaks. The transferred mock passed its own validation and reported mismatches for the proposed response. Selecting `shared/contracts.js` in the application map identified seven potentially affected files. Both older handoffs, keyboard focus, Markdown and print dispatch, resume matching and a 5,000-value flat mock also passed.
- Five-developer usability testing and measured time savings remain open. Browser layout and visual PDF checks remain unverified under the recorded environment restrictions.

### 2026-12-14 — pull request impact and repeated error grouping

- `npm run verify` passed 171 tests in 12 files and built 52 Vite modules. A previous run timed out in the existing navigation and retry test after five seconds. The full rerun passed with the original timeout.
- `npm run codegraph` recorded 38 nodes, 61 imports and zero unresolved imports. Route and UI tests exercised public visibility checks, pull request pagination, rename paths, invalid responses, merging overlapping import chains, offline samples and map selection.
- An inline Node check grouped 18,000 synthetic error lines (582,889 bytes) into 15 distinct groups in 81.41 ms in one local run. The top ten each had 1,200 occurrences. Tests also covered structured log records, stack frames, duplicate lines, manual selection, the file size limit and distinct guidance for listener permissions and unexpected collection types.
- An inline jsdom rehearsal loaded the production bundle with Express and injected GitHub responses. A simulated PR changing the shared contracts file and README identified seven other affected files and one unmapped path. Local file grouping, listener diagnosis, the comparison exports, both handoffs, keyboard focus, resume analysis and the mock lifecycle passed.
- A fresh local HTTP listener probe returned `EPERM`. Chrome startup failed on a socket operation, Firefox exited with signal 11 and an unauthenticated Node fetch to the GitHub API returned `ENOTFOUND`. Live GitHub traffic, TCP transport, real-browser rendering, printed PDF appearance and five-developer feedback remain unverified.

### 2026-12-15 — developer workspace UI and judge rehearsal

- `npm run verify` passed **181 tests across 12 files** and built 57 Vite modules. Production JavaScript was 215.39 kB (70.28 kB gzip). New UI checks include the offline sample and revision, filters, keyboard commands, focus restoration, browser history, delayed imports, UTF-8 limits, numeric formatting, confirmation, mock handoff, diagram navigation, large importer groups and edited resume output.
- `npm run codegraph` produced 43 application nodes, 78 local imports and zero unresolved imports. The local preview displays at most 50 files and the test navigated to the last of 60 direct importers using the paged list.
- `npm run benchmark:compatibility` detected both changes in all ten comparisons of two 1 MiB inputs with 12,000 orders each. Median Node processing time was 50.95 ms and maximum was 80.75 ms. `npm run benchmark:mock` completed all 36 workloads with hit-count and validation assertions, covering 3,600 in-process calls.
- An inline Node rehearsal loaded the production CSS and JavaScript in jsdom and routed requests through Express in process. An initial fixed wait missed the registration response. Waiting for the call button allowed the final rehearsal to complete. It exercised all seven tools, observed three download clicks, validated a generated response, detected three mismatches in the paired proposal, deleted the mock and checked zero breaks with two additions after revision. It also exercised the sample PR, importer selection, log frequencies, severity filtering, README diagram and resume bullet editor.
- Chrome startup failed at a socket operation with `Operation not permitted`. The rehearsal covers DOM interactions. Real-browser layout, assistive technologies, print appearance, live GitHub requests, TCP transport and timed developer sessions remain unverified. The README demo timings are targets.

### 2026-12-15 — code organization, indexing and validation

- A local reproduction showed that a transfer erased secondary-only notes, an absent `toString` key appeared as a function, the array length diagnostic showed a type instead of a count, and 300 missing fields yielded 200 rows without a truncation flag. Added regression cases for these behaviors.
- `npm run verify` passed **197 tests in 13 files**. Vite built 61 modules. Production JavaScript was 217.55 kB (71.30 kB gzip). The new checks also cover ignored example imports, parser failures, enum membership, delayed repository responses, mock handoffs, numeric overflow, pagination and unavailable browser storage.
- The repository already included Babel parser 7.29.14 transitively. An offline package-lock-only update declared that version directly as a development dependency. `npm run codegraph -- .` found 68 nodes and 137 imports. `npm run codegraph` restored the application map with 48 nodes and 99 imports. Both reported zero unresolved imports.
- An inline Node check loaded the generated map, verified unique edges and traced the shared contract through the mock service. A synthetic cycle with 10,000 files and 50,000 imports returned 5 direct and 9,994 indirect importers. Starting from two changed files yielded 9,998 other affected files. The documentation check resolved 53 local file links across four documents.
- `npm run benchmark:compatibility` detected both changes in all ten 1 MiB pairs. Median time was 75.38 ms and maximum was 170.61 ms. The previous median was 50.95 ms. These separate local runs do not establish a performance improvement. `npm run benchmark:mock` passed the hit-count and payload checks across 36 workloads with 3,600 calls.
- The production client rehearsal passed all seven tools in jsdom with Express in process. It covered three download actions, generated and proposed mock responses, endpoint deletion, the compatible revision, sample PR and analysis views. Real-browser layout, print appearance and live network integrations were outside this check.

### 2026-12-16 — API field-level impact and submission review

- The request was to trace API changes to the frontend code that uses those fields and check readiness for Build with Codex. Codex added a local JavaScript and TypeScript scanner, a sample checkout and receipt, filtering, Markdown locations and regression tests. The scanner finds possible reads by matching static paths against the selected response variable. Dynamic lookups and data passed between functions can escape analysis.
- `npm install --offline --workspace client --save-exact --package-lock-only --ignore-scripts --no-audit --no-fund @babel/parser@7.29.14` declared the already cached parser for the browser. An initial build caught a JSX syntax error and a UI test needed the sample mode flag. Both were corrected.
- `npm run verify` passed **207 tests in 14 files** and built 68 Vite modules. The main JavaScript bundle was 225.22 kB (73.90 kB gzip). The on-demand scanner bundle was 319.94 kB (84.66 kB gzip). `npm run codegraph` found 51 application nodes, 104 local imports and zero unresolved imports.
- An inline `node --experimental-vm-modules --input-type=module` rehearsal loaded the production build in jsdom with a stubbed health check. It traced ID and name to `Checkout.tsx:3:30` and `Checkout.tsx:4:37`, and email to `Receipt.ts:2:11`. The Markdown export included locations and omitted source and example values. The compatible revision cleared the previous matches and a fresh scan returned zero. Only the health request was observed.
- An inline `node --input-type=module` check counted 10,000 reads across 50 synthetic files, retained 20 locations for the field and skipped zero files. The same check resolved 60 relative file links across four documents.
- Chrome failed to start at a socket operation with `Operation not permitted`. Visual layout remains unverified. The public repository could not be verified through the web viewer or GitHub API because the viewer failed and the local DNS lookup failed. The [public event page](https://www.geeksforgeeks.org/build-with-codex) leaves cohort-specific instructions open. See the [submission checklist](docs/competition-readiness.md) for remaining checks. No deployment, public post or competition submission was made in this review.
