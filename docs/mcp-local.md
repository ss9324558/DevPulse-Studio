# Local MCP and codegraph setup

This repository keeps MCP configuration local and reviewable. It does not install a codegraph server or change the global Codex configuration because no specific official codegraph package was selected.

## Current state

- `config/codex.toml` is a repository-local settings template.
- `config/mcp.toml.example` provides inactive slots for codegraph, Git, and documentation servers.
- No MCP server is enabled by default.
- `npm run codegraph` produces an import map from local source into `.cache/codegraph.json` and `.cache/codegraph.mmd`. It uses static import syntax and does not provide semantic references, call graphs or MCP tools.
- `AGENTS.md` is the Codex entrypoint and points to the existing project guidance. `docs/skills.md` documents local workflows without claiming an installed skill package.

## Enabling a server

1. Select the server's official package or repository.
2. Review its permissions and executable command.
3. Copy only its block into the Codex MCP configuration supported by your installation.
4. Run a read-only smoke check against this repository.
5. Record the package, version, command, and result in `codex_evidence.md`.

Never commit credentials, access tokens, or machine-specific absolute paths.
