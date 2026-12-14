# DevPulse Studio

DevPulse Studio combines five developer tools in one workspace. The four analysis modules use deterministic mock responses and need no AI credentials. The API mock server generates live temporary endpoints in memory.

- Code Auditor checks snippets and diffs for common credential, evaluation, SQL, shell and HTML risk patterns.
- Log Analyzer identifies timeout, connection, DNS and missing-value patterns and provides patch templates.
- README Generator fetches public GitHub metadata, drafts documentation and diagram source, and transfers selected files for audit. Its sample repository works without network access.
- Resume Matcher compares recognized skill keywords and offers an editable bullet template. Its score is a demonstration, not an ATS prediction.
- API Mocker creates endpoints, simulates status/latency, counts hits, validates sample payloads and deletes or expires endpoints.

## Quick start

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. The API runs at `http://localhost:5000`.

## Verification

```bash
npm test
npm run build
```

Run `npm run benchmark:mock` to measure in-process generation at 1, 50 and 100 registered endpoints. It checks hit counts and reports latency, throughput and heap after cleanup.

Run `npm run format` to apply the shared Prettier style, or `npm run format:check` to check it without changing files. The project uses two-space indentation, single-quoted JavaScript strings, no optional semicolons, and a 100-column target. EditorConfig provides matching editor defaults. Generated artifacts, dependency directories, local environment files and the lockfile are excluded from formatting.

Dependencies are locked in `package-lock.json`. The project uses a writable, ignored `.npm-cache` directory. In this sandbox, install from the recovered cache with `npm ci --offline --ignore-scripts --no-audit --no-fund`. See [cache recovery](./docs/npm-cache.md) for details. Lifecycle scripts require an unrestricted environment, while the installed native binaries have been validated by a passing Vite production build.

API tests run the Express middleware in process because this sandbox blocks TCP listeners. On a machine with local networking, run `DEVPULSE_TEST_TRANSPORT=http npm test` for the optional HTTP transport check. Browser execution has not yet been verified.

Automated checks cover the server routes, client interactions in jsdom, handoffs, and export actions. A production build also passes. [Build progress](./docs/build-progress.md) records the part-by-part status. A real browser, live GitHub traffic, PDF output appearance and external MCP servers remain unverified in this sandbox. Live Gemini/Groq adapters are unavailable and return a structured 503 error.

The interface preserves drafts across modules and protects existing edits during handoffs. Reports support clipboard copy, Markdown downloads and browser print-to-PDF. Provider settings store optional BYOK values only in `sessionStorage`. Mock mode never calls an AI provider.

Mermaid.js and Faker were unavailable in the cache. The app uses native fake-data generators and a safe SVG preview for the generated LR/TD flowchart subset. Full Mermaid syntax falls back to readable source. No remote script is required.

Run `npm run codegraph` to generate `.cache/codegraph.json` and `.cache/codegraph.mmd`. This is a local static import map. MCP server templates remain inactive.

See [AGENT.md](./AGENT.md) for repository instructions, [DESIGN.md](./DESIGN.md) for contracts, [docs/mcp-local.md](./docs/mcp-local.md) for local MCP configuration, and [codex_evidence.md](./codex_evidence.md) for observed build evidence.
