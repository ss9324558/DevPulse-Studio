# Sequential build progress

Work proceeds through the agreed parts in order. Source already in the repository is a scaffold until its runtime checks pass. Each part records observed checks in `codex_evidence.md`.

| Part | Deliverable | Current status | Acceptance check |
| --- | --- | --- | --- |
| 0 | Install and verify baseline | Verified with recovered offline cache and in-process tests | Clean offline install, 22 passing tests, production build |
| 1 | Backend foundation | Implemented and verified in process | Health, JSON errors, payload cap, CORS, structured rate limit errors |
| 2 | AI orchestration | Implemented and verified in process | Contract validation, deterministic mock mode, BYOK/provider headers, unavailable live adapter |
| 3 | Shared frontend shell | Scaffold present | Browser smoke check, navigation, accurate health badge, loading and errors |
| 4 | Code Auditor | Basic mock scaffold present | Vulnerable and safe samples, severity, useful findings |
| 5 | Log Analyzer | Basic mock scaffold present | Timeout, connection, DNS and application logs, proposed patch |
| 6 | Workspace handoffs | Pending | Transfer, replacement, clearing, preserve manual edits |
| 7 | GitHub integration | Pending | Public tree and file retrieval, URL validation, content limits, upstream failures |
| 8 | README and diagrams | Pending | README generation, isolated Mermaid errors, selected files sent to auditor |
| 9 | Resume matcher | Pending | Two required inputs, skills and keyword comparison, sample fixtures |
| 10 | API mock server | Pending | Register, live response, validate, delete, expiry, capacity and concurrency |
| 11 | Export and polish | Pending | Markdown download, print layout, clipboard, keyboard and responsive checks |
| 12 | Local tooling and evidence | Inactive templates present | Verified server configuration where available, accurate final evidence |

## Environment and next part

The original DNS/cache blocker was resolved for local installation by rebuilding a writable project cache from existing archives. `npm ci --offline --ignore-scripts --no-audit --no-fund` installs the locked dependency graph. See `docs/npm-cache.md` for the recovery procedure and dependency updates.

The sandbox still blocks TCP listeners. Tests exercise actual Express middleware through Node HTTP objects in process. The optional HTTP transport and browser runtime remain unverified. The Vite production build passes. Live AI adapters and external MCP servers remain unavailable as documented.

Part 3 is next. Extract reusable client components, correct the hardcoded mode badge using health state, and verify navigation and stale-request handling. Existing Part 3 source is a scaffold, not a completed feature.
