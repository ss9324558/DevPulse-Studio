# DevPulse Studio

DevPulse Studio is a developer-focused workspace for code review and incident debugging. The first release includes a Code Security Auditor and a Log Root-Cause Analyzer backed by deterministic mock AI, so it runs locally without provider credentials.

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

Dependencies are locked in `package-lock.json`. The project uses a writable, ignored `.npm-cache` directory. In this sandbox, install from the recovered cache with `npm ci --offline --ignore-scripts --no-audit --no-fund`. See [cache recovery](./docs/npm-cache.md) for details. Lifecycle scripts require an unrestricted environment, while the installed native binaries have been validated by a passing Vite production build.

API tests run the Express middleware in process because this sandbox blocks TCP listeners. On a machine with local networking, run `DEVPULSE_TEST_TRANSPORT=http npm test` for the optional HTTP transport check. Browser execution has not yet been verified.

Parts 0–2 have passing automated checks. [Build progress](./docs/build-progress.md) tracks the remaining features. Mock analyzer results are demonstrations and use deterministic checks. Live Gemini/Groq adapters remain planned.

See [AGENT.md](./AGENT.md) for repository instructions, [DESIGN.md](./DESIGN.md) for contracts, [docs/mcp-local.md](./docs/mcp-local.md) for local MCP configuration, and [codex_evidence.md](./codex_evidence.md) for observed build evidence.
