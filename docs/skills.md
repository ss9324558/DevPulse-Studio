# Repository workflows

The project keeps agent behavior explicit so each build can be reviewed.

`AGENTS.md` loads the project guidance in `AGENT.md`. This document describes workflows. It does not install or register a skill package.

- **Repository guidance:** read `AGENT.md`, `DESIGN.md`, and `codex_evidence.md` before editing.
- **Implementation:** work in small, reviewable modules and preserve the API contracts.
- **Testing:** add a focused test for every route or user-visible behavior and run the documented checks.
- **Security:** keep provider keys server-side, preserve mock mode, validate input, and avoid secrets in evidence.
- **Evidence:** record observed commands and outcomes only after they run. Record skipped or unavailable checks with reasons.
- **MCP setup:** enable only explicitly selected official servers and document their permissions.
- **Local import map:** run `npm run codegraph` after source imports change. Inspect unresolved imports in `.cache/codegraph.json`.
- **Client verification:** jsdom interaction tests run within the root test command. They cover navigation, stale results, sample data, both handoffs, settings and exports. Real browser layout verification is a separate, currently unavailable check.
