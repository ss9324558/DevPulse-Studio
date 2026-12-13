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

See [AGENT.md](./AGENT.md) for repository instructions, [DESIGN.md](./DESIGN.md) for contracts, [docs/mcp-local.md](./docs/mcp-local.md) for local MCP configuration, and [codex_evidence.md](./codex_evidence.md) for observed build evidence.
