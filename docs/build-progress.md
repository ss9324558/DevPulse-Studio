# Sequential build progress

Work proceeds through the agreed parts in order. Source already in the repository is a scaffold until its runtime checks pass. Each part records observed checks in `codex_evidence.md`.

| Part | Deliverable                 | Current status                                             | Acceptance check                                                                                          |
| ---- | --------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 0    | Install and verify baseline | Verified with recovered offline cache and in-process tests | Clean offline install, 171 passing tests, production build                                                |
| 1    | Backend foundation          | Implemented and verified in process                        | Health, JSON errors, payload cap, CORS, structured rate limit errors                                      |
| 2    | AI orchestration            | Implemented and verified in process                        | Contract validation, deterministic mock mode, BYOK/provider headers, unavailable live adapter             |
| 3    | Shared frontend shell       | Implemented, tested in jsdom                               | Draft persistence, navigation, health retry, accurate mode indicator and stale-request protection         |
| 4    | Code Auditor                | Implemented, tested                                        | Safe/vulnerable samples, five risk-pattern categories and structured severity                             |
| 5    | Log Analyzer                | Implemented, tested                                        | Timeout, connection, DNS and application patterns with transferable patch templates                       |
| 6    | Workspace handoffs          | Implemented, tested                                        | Explicit replacement of edited drafts, clearing and late-result rejection                                 |
| 7    | GitHub integration          | Implemented, tested with injected upstream responses       | URL/host checks, public metadata, content caps, binary rejection and upstream errors                      |
| 8    | README and diagrams         | Implemented with bounded SVG preview                       | Sample repo flow, README draft, Mermaid source, invalid-source isolation and file handoff                 |
| 9    | Resume matcher              | Implemented, tested                                        | Required JD, recognized skill overlap, missing keywords and editable bullet template                      |
| 10   | API mock server             | Implemented with native generators, tested                 | Registration, method/status, validation, deletion, expiry, capacity, latency and concurrent hits          |
| 11   | Export and polish           | Implemented, DOM actions tested                            | Markdown download and URL cleanup, clipboard, print action, focus controls and responsive/print CSS       |
| 12   | Local tooling and evidence  | Implemented for local-only scope                           | AGENTS entrypoint, generated import map with zero unresolved imports, inactive MCP templates and evidence |

## Environment and next part

The original DNS/cache blocker was resolved for local installation by rebuilding a writable project cache from existing archives. `npm ci --offline --ignore-scripts --no-audit --no-fund` installs the locked dependency graph. See `docs/npm-cache.md` for the recovery procedure and dependency updates.

The sandbox still blocks TCP listeners. Tests exercise actual Express middleware through Node HTTP objects in process and client interactions in jsdom. Optional TCP transport, a real browser, PDF appearance and live GitHub traffic remain unverified. The Vite production build passes. Live AI adapters and external MCP servers remain unavailable as documented.

The remaining implementation parts have landed. Full Mermaid.js and Faker packages could not be installed from the available cache. Generated diagrams use a safe LR/TD SVG preview with source fallback, and sample data uses native crypto-based generators. These substitutions preserve the offline workflows but do not provide the full libraries' capabilities. Official event submission criteria still need verification against the organizer's instructions before claiming submission readiness.

## Reliability and scaling iteration

1. **README editor** — The picker checks tree shape and file paths, ignores invalid entries and preserves editable free text. The regression test covers recovery after correcting the metadata.
2. **API Mocker** — Registration checks the maximum serialized validation request. Tests cover the exact 100 KiB boundary and oversized output. Editing a sample clears its verdict and invalidates pending validation.
3. **Requests and readiness** — Client cancellation and the deadline work together. Tests cover a stalled analysis, navigation, retry and the unavailable live mode.
4. **GitHub** — A service-local map shares pending metadata reads. Tests cover five overlapping file reads, repository separation, visibility changes and retry after failure.
5. **Scale and demo** — `npm run benchmark:mock` exercises 36 cases. The production bundle passed an in-process jsdom rehearsal with Express. TCP, browser rendering and visual PDF checks remain blocked in this environment. See [observed results](../codex_evidence.md).

The registry retains its 100-endpoint cap. Reads check one ID and registration reclaims expired slots. Generation performs one assignment per output field. Multiple server replicas would require shared endpoint state, atomic hit counts and a shared rate-limit policy.

## API compatibility and dependency impact

The default API Compatibility view compares two JSON responses locally, infers required fields and types, exports JSON Schema, Markdown and a runnable Node test, and prepares a placeholder example for API Mocker. The existing flat schema mode and the nested example mode have separate validation rules. Change Impact accepts local import maps for JS and TS projects.

The automated checks include 50 synthetic response pairs, an actual log analysis response, an exported Node test with passing and failing inputs, a 10,000-node graph and a production-bundle rehearsal in jsdom. See [the demo walkthrough](../README.md#try-the-comparison-workflow) and [observed results](../codex_evidence.md).

## Pull request impact and incident triage

Change Impact now reads public pull request file lists, combines pages and matches current and previous paths against the local import map. The offline example covers a changed file, a rename and a file outside the map. Log Analyzer groups repeated messages from editor input or a local file, recognizes structured messages and distinguishes the listener permission failure from the collection type error found during development.

The production client and Express rehearsal used simulated GitHub responses. Live GitHub traffic still requires DNS connectivity. The browser and TCP restrictions remain reproducible.

### Remaining developer validation

Have five developers independently compare two response versions, identify the changes that could affect their client and produce a failing regression test. Use equivalent examples for their current workflow and DevPulse, alternating the order. Record time to correct diagnosis, missed changes, false alarms, task completion without assistance and where they got stuck. No participant sessions or time savings have been measured. Real-browser rendering, TCP and PDF appearance remain open.

## Developer workspace redesign

The default comparison now offers a one-click sample, a compatible revision, local JSON imports and formatting, field search, impact filters and explanations. The mock workflow includes editable settings, an expiry timer and explicit validation of the paired proposal. The importer preview is capped at 50 files, with paginated groups for the complete result. Analysis views add severity filtering, error frequency bars, repository search, a diagram switch and editable resume bullets.

The [judge demo](../README.md#suggested-three-minute-judge-demo) is a proposed running order. See [observed checks](../codex_evidence.md) for the production DOM rehearsal.

### Remaining UX checks

- Check 360, 600, 899, 900, 1199, 1200 and 1440 px widths in a browser. Check keyboard-only operation, dialog focus, screen reader announcements, reduced motion, high contrast, 200% zoom and print preview. Test long paths, horizontally scrolled JSON, large inputs and slow requests.
- Have five developers try the comparison, fix and mock flow independently. Record task completion, errors and time. Targets are at least four unaided completions, identifying a break within 15 seconds and registering a sample mock within 60 seconds. Screen for critical accessibility defects before claiming readiness.
- The Node benchmarks exclude browser rendering. Browser and participant targets remain unmeasured.

## Code organization and validation

The [developer guide](./developer-guide.md) traces each feature to its source and tests. The endpoint registry delegates schema compilation, payload generation and validation to a separate contract module. Flat validation reports omitted diagnostics and actual array counts. The workspace reducer protects secondary notes and retains completed results when a transfer fails.

Import scanning now uses the Babel parser and a directory index. Importer groups, pull request lists and the changed-file picker share pagination. The UI preserves the last valid graph after a failed import and identifies it as the previous map. See [verification evidence](../codex_evidence.md).

## Field-level impact and competition review

API Compatibility now maps changed JSON paths to possible reads in browser-local JavaScript and TypeScript source. The built-in checkout and receipt example produces three references in two files. The report exports locations. The [submission review](./competition-readiness.md) separates observed project checks from participant-specific details and includes draft presentation copy.
