# DESIGN.md — System Architecture & API Specification

## 1. System Architecture
**DevPulse Studio** uses a decoupled client-server architecture designed for zero-config local demos (`USE_MOCK_AI=true`) and optional live LLM execution (server-side key or client BYOK).

```mermaid
flowchart LR
    Client["React 18 + Vite Client\n(Sidebar, 5 Modules, WorkspaceContext)"] -->|JSON + x-user-api-key| Middleware["Express Middleware\n(CORS, Rate Limiter, Validator)"]
    Middleware --> Health["GET /api/health"]
    Middleware --> Analyze["POST /api/analyze"]
    Middleware --> Mock["/api/mock/*"]
    Middleware --> GitHub["/api/github/*"]

    Analyze --> AIService["aiService.js\n(Gemini / Groq / Mock Fallback)"]
    Mock --> MockStore["mockStore.js\n(In-Memory TTL + @faker-js/faker)"]
    GitHub --> GitHubService["githubService.js\n(Public REST Tree & File Fetcher)"]
```

- **Client (`/client`):** Single-page dashboard with persistent left sidebar navigation, a `WorkspaceContext` for cross-module handoffs, a top status bar indicating `Mock Mode` vs. `Live AI`, and a password-masked BYOK modal stored strictly in `sessionStorage`.
- **Server (`/server`):** Stateless Express REST API handling prompt orchestration, GitHub public tree/file fetching, dynamic mock endpoint generation, input validation, and IP-based rate limiting.

---

## 2. Core API Contracts

### Common Error Response Format
All `4xx` and `5xx` responses follow a uniform JSON envelope:
```json
{
  "success": false,
  "error": {
"code": "INVALID_INPUT | RATE_LIMITED | UPSTREAM_ERROR | NOT_FOUND | FORBIDDEN | INTERNAL_ERROR",
    "message": "Human-readable explanation",
    "details": "Optional validation or field-level context"
  }
}
```

### `GET /api/health`
Returns server readiness and active AI mode (never exposes API keys).
```json
{
  "success": true,
  "status": "ok",
  "mockMode": true,
  "provider": "gemini",
  "uptimeSeconds": 42
}
```

### `POST /api/analyze` (Universal AI Orchestrator)
Handles Modules 1, 2, 3, and 4 via a unified payload contract.
- **Optional Headers:**
  - `x-user-api-key`: Client BYOK key (overrides server env key for this request only; never logged).
  - `x-ai-provider`: `gemini` | `groq` (defaults to server `AI_PROVIDER`).
- **Request Body:**
  ```json
  {
    "module": "code-auditor | log-analyzer | readme-gen | resume-matcher",
    "primaryInput": "string (required, max 30,000 chars)",
    "secondaryInput": "string (optional context, e.g., job description, language, or repo metadata)"
  }
  ```
- **Response Body (`200 OK`):**
  ```json
  {
    "success": true,
    "mocked": false,
    "module": "code-auditor",
    "summary": "High-level executive finding",
    "score": 85,
    "sections": [
      {
        "title": "Section Heading",
        "severity": "info | low | medium | high | critical",
        "content": "Markdown or structured text"
      }
    ],
    "diagram": "Optional Mermaid.js syntax string (used by readme-gen)",
    "suggestedAction": {
      "label": "Optional cross-module CTA",
      "targetModule": "code-auditor",
      "payload": "Optional prefill string"
    }
  }
  ```

### Module 5: Instant API Mock & Contract Tester (`/api/mock`)
- **`POST /api/mock/register`** — Registers a temporary JSON schema in memory (default TTL: 30 minutes, max 100 active endpoints, `delayMs` clamped to `0–5000`).
  - **Request:**
    ```json
    {
      "name": "users-api",
      "method": "GET",
      "delayMs": 250,
      "statusCode": 200,
      "count": 3,
      "schema": {
        "id": "uuid",
        "name": "fullName",
        "email": "email",
        "role": ["admin", "member", "viewer"]
      }
    }
    ```
  - **Response (`201 Created`):** `{ "success": true, "endpointId": "abc123", "url": "/api/mock/live/abc123", "expiresAt": "ISO-8601" }`
- **`ALL /api/mock/live/:endpointId`** — Waits `delayMs`, increments hit counter, and returns dynamic `@faker-js/faker` JSON matching the registered schema.
- **`POST /api/mock/validate`** — Validates a sample response payload against a registered schema and returns field-level type mismatches and latency metrics.
- **`DELETE /api/mock/:endpointId`** — Removes a registered mock endpoint early.

### Module 3 & Cross-Module Link: GitHub Fetcher (`/api/github`)
- **`GET /api/github/tree?repoUrl=https://github.com/owner/repo`**
  - Strictly validates `repoUrl` hostname (`github.com`) and path (`owner/repo`) to prevent SSRF.
  - Fetches repository metadata (stars, default branch, primary language) and truncated file tree from GitHub's public REST API.
- **`GET /api/github/file?repoUrl=https://github.com/owner/repo&path=src/index.js`**
  - Fetches raw file content (capped at 50 KB) to power the **Repo-to-Audit Pipeline**.

---

## 3. Frontend Architecture & Cross-Module Workflows

### Shared UI & State (`WorkspaceContext`)
- **Sidebar & Header:** Persistent navigation across the 5 modules, live `Mock Mode` / `Live AI` badge, and `SettingsModal` for BYOK configuration.
- **Standard Module Layout:** Every module provides:
  1. **Load Sample Data** button (one-click demo payload).
  2. **Primary / Secondary Input** panels with character count and validation feedback.
  3. **Structured Output** panel with `MarkdownRenderer`, copy-to-clipboard buttons, and error-bounded `MermaidBlock`.

### Connected Pipelines
1. **Repo-to-Audit Pipeline (`readme-gen` → `code-auditor`):** After generating a `README.md` and architecture diagram in **Module 3**, users can select key source files from the fetched tree and click **"Audit Key Files"** to populate **Module 1** via `WorkspaceContext.transferPayload`.
2. **Error-to-Patch Pipeline (`log-analyzer` → `code-auditor`):** After diagnosing a stack trace in **Module 2**, users can click **"Verify Fix Security"** to send the proposed patch snippet directly to **Module 1** for regression/security checks.

### Export Capabilities (Phase 3)
- **Export to Markdown / PDF:** Module analysis outputs (security reports, root-cause summaries, generated `README.md`, and ATS match reports) support one-click `.md` download and clean print-to-PDF export.

---

## 4. Reliability, Security & Testing Strategy
- **LLM Output Resilience:** `aiService.js` enforces JSON-mode prompting, strips accidental markdown fences (` ```json `), and falls back to structured markdown wrapping if parsing fails.
- **Rate Limiting & Payload Caps:** `express.json({ limit: '100kb' })` plus `express-rate-limit` on `/api/*` routes.
- **Automated Testing:** Vitest with Node HTTP objects exercises the Express middleware without opening a port. `DEVPULSE_TEST_TRANSPORT=http npm test` selects real TCP where listeners are permitted. Current coverage includes health, both implemented analyzer modules, input validation, payload limits, CORS and rate limits. The remaining modules and GitHub/mock-server route suites follow their implementation parts.

The server loads `server/.env` before root `.env`, preserving values already set in the process. `CLIENT_ORIGIN` and `RATE_LIMIT_MAX` take precedence over the supported legacy aliases `CLIENT_URL` and `RATE_LIMIT_MAX_REQUESTS`. Invalid environment values fail at application startup. CORS rejects unmatched browser origins with `403 FORBIDDEN`, JSON payloads above 100 KB return `413 INVALID_INPUT`, unsupported request encodings return `415 INVALID_INPUT`, and rate limiting returns `429 RATE_LIMITED` with retry headers. Rate limiting is scoped to `/api` and preflight requests do not consume quota.

Parts 0–2 currently implement the foundation and the two-module mock orchestrator. Live adapters are unavailable and return `503 UPSTREAM_ERROR`. Provider headers accept `gemini` and `groq`. BYOK values are not stored or echoed. The other three modules in this design remain planned.

---

## 5. Phased Delivery Plan
| Phase | Timeline | What to Build |
| :--- | :--- | :--- |
| **Phase 1: Workshop MVP** | 90-Minute Session | Unified React sidebar shell, Node.js `/api/analyze` router (`USE_MOCK_AI=true`), **Module 1 (Code Security Auditor)**, and **Module 2 (Log Root-Cause Analyzer)**. |
| **Phase 2: Contest Expansion** | Week 1–2 Post-Workshop | **Module 3 (README & Mermaid Diagram Generator)** using GitHub's public REST API (`/api/github/*`) and **Module 4 (Resume vs. JD Matcher)**, plus cross-module pipelines. |
| **Phase 3: Polish & Testing** | Week 3–4 Post-Workshop | **Module 5 (Instant API Mock Server)** using `@faker-js/faker` (`/api/mock/*`), export-to-Markdown/PDF buttons, automated Vitest unit & integration tests, and deployment configs. |
