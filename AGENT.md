# AGENT.md — DevPulse Studio (Developer Verification Workspace)

> **Purpose:** This file is the single source of truth for AI coding agents and contributors working on **DevPulse Studio**. Read this file and [DESIGN.md](./DESIGN.md) before making architectural or code changes.

---

## 1. Project Overview

**DevPulse Studio** is a unified React + Node.js developer and career productivity workspace with seven tools. API Compatibility is the default view.

1. **Smart PR & Code Security Auditor (`code-auditor` — Module 1):** Analyzes code snippets or GitHub PR diffs for security vulnerabilities, logic bugs, and refactoring improvements.
2. **Interactive Log & Error Root-Cause Analyzer (`log-analyzer` — Module 2):** Parses server crash logs and stack traces into plain-English root causes, probable triggers, and terminal fix steps.
3. **Automated README & Architecture Diagram Generator (`readme-gen` — Module 3):** Fetches public GitHub repository trees to generate a structured `README.md` and Mermaid.js architecture diagram.
4. **Job Description vs. Resume Skill-Gap Matcher (`resume-matcher` — Module 4):** Compares a resume against a job description to return an ATS match score, missing keywords, and tailored bullet rewrites.
5. **Instant API Mock & Contract Tester (`api-mocker` — Module 5):** Generates live mock REST endpoints and realistic payloads from a JSON schema, with configurable latency and contract validation. Supports flat schemas and nested examples.
6. **API Compatibility (`api-compare`):** Compares response shapes locally, exports a report, JSON Schema and a Node regression test, and prepares a placeholder mock from a baseline.
7. **Change Impact (`change-impact`):** Reads a static import map locally and shows direct importers, indirect importers and cycles involving a selected file.

---

## 2. Tech Stack

- **Frontend (`/client`):** React 18, Vite, plain CSS, a safe Markdown subset and SVG flowchart preview. Mermaid-compatible source is exported. Mermaid.js and Faker are unavailable offline.
- **Backend (`/server`):** Node.js (ESM), Express, CORS, `dotenv`, `express-rate-limit`, native crypto-based sample data generators.
- **AI Runtime:** Four deterministic mock analyzers. Gemini/Groq headers are validated, while unimplemented live adapters return structured 503 errors.
- **Testing:** Vitest with Node HTTP request/response objects exercising the Express middleware in process. Optional TCP transport uses Node fetch. Prettier provides shared formatting. ESLint remains planned.

---

## 3. Repository & Folder Structure

```text
/
├── AGENT.md                  # Agent instructions, coding rules, and workflow
├── DESIGN.md                 # System architecture, API contracts, and UI specs
├── codex_evidence.md         # Build log, reasoning discipline, and ADR evidence
├── .env.example              # Environment variable template (never commit .env)
├── client/
│   ├── src/
│   │   ├── components/       # Shared UI (Sidebar, Header, DemoDataButton, SettingsModal, MarkdownRenderer, MermaidBlock)
│   │   ├── context/          # WorkspaceContext (cross-module handoffs, BYOK session key, mock-mode status)
│   │   ├── hooks/            # Reusable hooks (useAnalyze, useClipboard, useDemoData)
│   │   ├── modules/          # CodeAuditor.jsx, LogAnalyzer.jsx, ReadmeGenerator.jsx, ResumeMatcher.jsx, ApiMocker.jsx
│   │   └── services/         # API client wrapper (handles x-user-api-key header & error normalization)
└── server/
    ├── middleware/           # errorHandler.js, rateLimiter.js, validateRequest.js
    ├── routes/               # health.js, analyze.js, mock.js, github.js
    ├── services/             # aiService.js, mockData.js, prompts.js, mockStore.js, githubService.js
    └── tests/                # Vitest unit & route integration tests
```

---

## 4. Environment & Commands

### Environment Variables (server `.env`, then root `.env`, with existing process values taking precedence)

- `PORT=5000` — Express server port
- `CLIENT_ORIGIN=http://localhost:5173` — Allowed CORS origin
- `USE_MOCK_AI=true` — Forces deterministic mock responses (must work with zero external API keys)
- `AI_PROVIDER=gemini` — Active provider (`gemini` | `groq`)
- `GEMINI_API_KEY=` / `GROQ_API_KEY=` — Server-side fallback keys (optional when `USE_MOCK_AI=true`)
- `GITHUB_TOKEN=` — Optional token to raise GitHub REST API rate limits
- `RATE_LIMIT_WINDOW_MS=60000` / `RATE_LIMIT_MAX=30` — API rate-limit defaults

### Standard Commands

- **Install:** `npm install` (run in `/client` and `/server`, or root workspace if configured)
- **Dev (Client + Server):** `npm run dev`
- **Test:** `npm test` (runs Vitest suite; must pass with `USE_MOCK_AI=true`)
- **Build:** `npm run build` (verifies Vite production bundle)
- **Offline install in this sandbox:** `npm ci --offline --ignore-scripts --no-audit --no-fund` using the ignored project `.npm-cache`. See `docs/npm-cache.md` for recovery and the lifecycle-script limitation.
- **Full check:** `npm run verify`
- **Local import map:** `npm run codegraph` generates ignored JSON and Mermaid artifacts under `.cache/`.
- **Formatting:** `npm run format` applies Prettier to supported project files. `npm run format:check` checks formatting without rewriting. Keep the two-space, single-quote, semicolon-free style defined in `.prettierrc.json`.

---

## 5. Agent Workflow & Execution Protocol

1. **Context First:** Inspect `AGENT.md` and `DESIGN.md` before creating new routes, modules, or shared state.
2. **Contract Alignment:** Keep request/response payloads strictly aligned with the schemas in `DESIGN.md`. Update `DESIGN.md` if a contract changes.
3. **Incremental Verification:** After implementing a route or module, run `npm test` and verify both live-schema validation and `USE_MOCK_AI=true` behavior.
4. **Evidence Tracking:** Log significant milestones, reasoning choices, and observed test results in `codex_evidence.md`. Never claim a command, integration, or phase passed until it has actually run. Record skipped checks and limitations explicitly, and never place credentials or full logs in the evidence file.

---

## 6. Strict Coding, Security & UX Rules

1. **API Key Safety (BYOK + Server):**
   - Never hardcode API keys or expose server keys in `/client`.
   - All LLM calls must proxy through `/server`.
   - Support optional `x-user-api-key` and `x-ai-provider` headers for Bring-Your-Own-Key (BYOK) users; store BYOK keys only in browser `sessionStorage` and never log them on the server.
2. **Mandatory Mock Mode (`USE_MOCK_AI=true`):**
   - Every AI-powered module must return rich, realistic, schema-compliant responses when `USE_MOCK_AI=true` (or when no API key is configured) so live demos never fail on rate limits or missing credentials.
3. **Input Validation & Safe Parsing:**
   - Validate all request bodies and query parameters; return structured `400` JSON errors on empty inputs, oversized payloads, or malformed JSON.
   - Validate `repoUrl` in `/api/github/*` strictly against `https://github.com/<owner>/<repo>` to prevent SSRF.
   - Strip markdown code fences and safely parse LLM JSON outputs with a graceful fallback if the model returns non-JSON text.
4. **One-Click Demo Data & Resilient UI:**
   - Every module view must include a **"Load Sample Data"** button for immediate testing.
   - Handle loading, empty, and error states gracefully. Keep diagram previews inside an error boundary and preserve unsupported Mermaid source without executing it.
5. **Lifecycle & Testing Discipline:**
   - Write Vitest tests for every backend route (valid input, malformed input, mock mode, and rate-limit/error paths).
   - Keep components modular and avoid duplicating fetch/clipboard/demo logic across modules.

6. **Codex and MCP Discipline:**
   - Treat repository-local configuration templates as documentation and do not alter the user's global Codex configuration.
   - Enable only explicitly selected official MCP servers and document their package, permissions, and smoke-test result.
   - Do not invent or claim a codegraph integration when the server package is unavailable.
