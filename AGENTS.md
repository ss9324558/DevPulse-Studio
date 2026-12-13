# DevPulse Studio agent entrypoint

Read `AGENT.md` for project rules, `DESIGN.md` for API contracts, `docs/build-progress.md` for current implementation status, and `codex_evidence.md` for observed verification before changing this project.

Use the root npm workspace scripts. `npm run verify` runs the tests and production build. Use `npm ci --offline --ignore-scripts --no-audit --no-fund` with the recovered cache in this sandbox, as documented in `docs/npm-cache.md`.

Update evidence only after observing checks. Keep tokens, API keys and environment values out of generated artifacts and logs. External MCP servers are inactive templates until a specific server is selected. `npm run codegraph` creates a local static import map without an external server.
