# Skills used by this repository

The project keeps agent behavior explicit so each build can be reviewed.

- **Repository guidance:** read `AGENT.md`, `DESIGN.md`, and `codex_evidence.md` before editing.
- **Implementation:** work in small, reviewable modules and preserve the API contracts.
- **Testing:** add a focused test for every route or user-visible behavior and run the documented checks.
- **Security:** keep provider keys server-side, preserve mock mode, validate input, and avoid secrets in evidence.
- **Evidence:** record observed commands and outcomes only after they run. Record skipped or unavailable checks with reasons.
- **MCP setup:** enable only explicitly selected official servers and document their permissions.
