# DESIGN.md — System Architecture & API Specification

## 1. System Architecture

**DevPulse Studio** uses a decoupled client-server architecture designed for zero-config local demos (`USE_MOCK_AI=true`) and optional live LLM execution (server-side key or client BYOK).

```mermaid
flowchart LR
    Client["React 18 + Vite Client\n(Sidebar, 7 Modules, WorkspaceContext)"] -->|JSON + x-user-api-key| Middleware["Express Middleware\n(CORS, Rate Limiter, Validator)"]
    Middleware --> Health["GET /api/health"]
    Middleware --> Analyze["POST /api/analyze"]
    Middleware --> Mock["/api/mock/*"]
    Middleware --> GitHub["/api/github/*"]

    Analyze --> AIService["aiService.js\n(Gemini / Groq / Mock Fallback)"]
    Mock --> MockStore["mockStore.js\n(In-memory TTL and native generators)"]
    GitHub --> GitHubService["githubService.js\n(Public REST Tree & File Fetcher)"]
```

- **Client (`/client`):** Single-page dashboard with persistent left sidebar navigation, a `WorkspaceContext` for cross-module handoffs, tool-specific processing and connection status, and a password-masked BYOK modal stored strictly in `sessionStorage`.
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

Returns server health, configured mode and analysis readiness. A healthy server can still report `analysisAvailable: false` when live mode is selected. The UI then displays “Live AI unavailable”.

```json
{
  "success": true,
  "status": "ok",
  "mockMode": true,
  "analysisAvailable": true,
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
- **`ALL /api/mock/live/:endpointId`** — Waits `delayMs`, increments hit counter, and returns dynamically generated JSON matching the registered schema.
- **`POST /api/mock/validate`** — Validates a sample response payload against a registered schema and returns field-level type mismatches and latency metrics.
- **`DELETE /api/mock/:endpointId`** — Removes a registered mock endpoint early.

### Nested mock examples

`POST /api/mock/register` also accepts an `example` object or array in place of `schema` and `count`. The method, status, delay, hit count, expiry and deletion rules apply to both modes.

```json
{ "name": "orders", "method": "GET", "example": { "orders": [{ "id": 1, "total": 1 }] } }
```

Example mode returns the original structure with string, numeric and boolean placeholders and preserves nulls. The server infers a contract from the example. Validation uses the same comparison as the browser, accepts extra fields and varying array lengths, and returns `warnings` and `truncated` alongside the usual validation result. A check can be valid with warnings, for example when arrays are empty.

### Module 3 & Cross-Module Link: GitHub Fetcher (`/api/github`)

- **`GET /api/github/tree?repoUrl=https://github.com/owner/repo`**
  - Strictly validates `repoUrl` hostname (`github.com`) and path (`owner/repo`) to prevent SSRF.
  - Fetches repository metadata (stars, default branch, primary language) and truncated file tree from GitHub's public REST API.
- **`GET /api/github/file?repoUrl=https://github.com/owner/repo&path=src/index.js`**
  - Fetches raw file content (capped at 50 KB) to power the **Repo-to-Audit Pipeline**.

---

## 3. Frontend Architecture & Cross-Module Workflows

### Shared UI & State (`WorkspaceContext`)

- **Sidebar & Header:** Grouped navigation, a keyboard command menu, a mobile drawer, tool-specific status and provider settings. Hash routes contain only tool IDs. Drafts and completed reports remain in memory across navigation. The sidebar preference uses local storage. The provider and optional key use session storage.
- **Standard Module Layout:** The four analysis modules provide:
  1. **Load Sample Data** button (one-click demo payload).
  2. **Primary / Secondary Input** panels with character count and validation feedback.
  3. **Structured Output** panel with `MarkdownRenderer`, copy-to-clipboard buttons, and error-bounded `MermaidBlock`.

### API Compatibility and Change Impact

API Compatibility opens by default. The browser parses two JSON texts of up to 1 MiB each and a maximum depth of 64. A shared traversal records types and field presence across all objects at the same path. Required fields appear in every observed object there. Missing required fields, reduced required coverage and newly observed types are potential breaks. Added fields are allowed. Narrower observed types, absent optional fields and unknown item shapes warrant review. Reports retain all totals and display up to 200 changes in impact order. The generated Node test embeds the baseline structure and the shared comparison implementation. The downloadable JSON Schema describes the inferred types and required fields.

The one-click comparison and compatible revision use the same comparison engine. Syntax highlighting uses an escaped text overlay, with a plain editor for inputs above 32,768 characters or more than about 3,000 tokens. Formatting preserves the source number tokens. The optional mock handoff pairs a masked configuration with the proposal in tab memory. Accepting the handoff changes a draft. Registering sends the configuration. Using the proposal fills the validation editor locally. Validating submits a JSON payload including original values, subject to the 100 KiB serialized request limit.

API field impact matches the listed comparison paths against a user-selected response variable or dotted expression in JavaScript and TypeScript source. The browser loads the Babel parser on demand. The scanner follows simple local bindings, destructuring, optional chaining, literal accesses, array indexes, for-of loops and common inline array callbacks. It reports possible reads with one-based lines and columns. The scan uses up to 50 sources, 256 KiB each, with a 2 MiB aggregate budget. The result counts all detected reads and retains the first 20 locations per path. Parse failures identify the file and available line without including source. The Markdown report includes locations and skipped files. New comparisons clear the scan. No source upload or new API route is involved.

Change Impact accepts a local JSON import map up to 5 MiB with up to 10,000 nodes and 50,000 edges. Forward and reverse adjacency sets support iterative breadth-first traversal in O(V + E) time. Files reachable in both directions share a cycle with the selection. The preview groups the selection and up to 49 importers by distance. The changed-file picker, importer groups and pull request lists page through 50 results at a time. The picker also keeps the selected file available across pages. The static scanner parses JavaScript and TypeScript using Babel. It resolves relative imports, re-exports, literal dynamic imports and literal CommonJS calls against an index of discovered files. Duplicate references to one target produce a single edge. A syntax error leaves a diagnostic in the unresolved list and the CLI exits with a nonzero status after saving the partial map. Aliases, computed imports, runtime dispatch and nonliteral dependencies can leave gaps.

### Pull request impact and repeated errors

`GET /api/github/pull-files?pullUrl=https://github.com/owner/repository/pull/123&page=1` checks repository visibility and returns `success`, `repository`, `number`, `files`, `nextPage` and `limitReached`. Each entry contains `path`, `status` and, for renames, `previousPath`. The server discards patches. The optional page number spans 1–30. Each request retrieves up to 100 files with a 2 MB upstream response cap. The client indicates partial results when more pages are available. See the [GitHub pull request files API](https://docs.github.com/en/rest/pulls/pulls#list-pull-requests-files).

Change Impact matches both sides of a rename against local paths. A single breadth-first traversal from all matched files follows reverse imports. The affected set excludes changed files and counts each importer once. Path matching cannot confirm the repository revision. The user supplies a matching graph.

Log Analyzer groups recognized error lines with a map and retains a frequency ranking of up to ten groups. It ignores stack frames beginning with `at`, normalizes leading ISO timestamps, request or trace IDs and UUIDs, and extracts `message` or `msg` from structured records. Ties favor the earliest occurrence. The file picker works locally up to 1 MiB. Analyzing the editor submits its contents under the existing 30,000-character limit. The report uses counts and source line numbers, and the diagnosis follows the leading group.

### Connected Pipelines

1. **Repo-to-Audit Pipeline (`readme-gen` → `code-auditor`):** After generating a `README.md` and architecture diagram in **Module 3**, users can select key source files from the fetched tree and click **"Audit Key Files"** to populate **Module 1** via `WorkspaceContext.transferPayload`.
2. **Error-to-Patch Pipeline (`log-analyzer` → `code-auditor`):** After diagnosing a stack trace in **Module 2**, users can click **"Verify Fix Security"** to send the proposed patch snippet directly to **Module 1** for regression/security checks.

### Export Capabilities (Phase 3)

- **Export to Markdown / PDF:** Module analysis outputs (security reports, root-cause summaries, generated `README.md`, and ATS match reports) support one-click `.md` download and clean print-to-PDF export.

---

## 4. Reliability, Security & Testing Strategy

- The client applies a 20-second deadline to analysis and GitHub calls alongside cancellation on edits or navigation. Mock endpoint calls use a separate 10-second deadline.
- **Rate Limiting & Payload Caps:** `express.json({ limit: '100kb' })` plus `express-rate-limit` on `/api/*` routes.
- **Automated Testing:** Vitest with Node HTTP objects exercises the Express middleware without opening a port. `DEVPULSE_TEST_TRANSPORT=http npm test` selects real TCP where listeners are permitted. Tests cover health, all four analyzers, input validation, payload limits, CORS, rate limits, GitHub and temporary endpoints.

The server loads `server/.env` before root `.env`, preserving values already set in the process. `CLIENT_ORIGIN` and `RATE_LIMIT_MAX` take precedence over the supported legacy aliases `CLIENT_URL` and `RATE_LIMIT_MAX_REQUESTS`. Invalid environment values fail at application startup. CORS rejects unmatched browser origins with `403 FORBIDDEN`, JSON payloads above 100 KB return `413 INVALID_INPUT`, unsupported request encodings return `415 INVALID_INPUT`, and rate limiting returns `429 RATE_LIMITED` with retry headers. Rate limiting is scoped to `/api` and preflight requests do not consume quota.

All seven module interfaces are implemented. The four analyzer modules have deterministic mock behavior. Live adapters are unavailable and return `503 UPSTREAM_ERROR`. Provider headers accept `gemini` and `groq`. The browser stores optional BYOK values in session storage and sends them only to the server. The server does not persist or echo those values. The resume matcher requires `secondaryInput` containing the job description.

Overlapping requests for the same repository share one metadata read within the GitHub service. Both success and failure clear the pending entry, so the next batch rechecks visibility. GitHub calls use only `https://api.github.com`, reject redirects and non-public metadata, time out after 10 seconds, and cap response streams. Tree responses include `success`, `mocked`, `name`, `description`, `stars`, `defaultBranch`, `language`, `tree` and `truncated`. They retain at most 100 entries and 22,000 serialized characters of paths. File responses contain `success`, `path`, `content` and `bytes`, with a 50 KiB UTF-8 content limit. Binary files and invalid paths are rejected. Upstream failures map to `502 UPSTREAM_ERROR` and missing repositories/files map to 404. Sample repository data is local and explicitly marked as mocked.

The schema registration mode uses a flat shorthand with 1–50 fields. Supported tokens are `uuid`, `fullName`, `email`, `string`, `number`, `boolean` and `date`, or nonempty enums of up to 30 string/number/boolean values. UUID generation and validation use version 4. Nested schemas and prototype-related field names are rejected. `count` is 1–100, methods are GET/POST/PUT/PATCH/DELETE, and status codes are 200–599 except 204/205/304, which cannot carry the JSON body. Flat schemas return arrays, including count 1. Each call increments the hit count after its delay and re-checks expiry/deletion. `X-Mock-Hits` and `X-Mock-Latency-Ms` are exposed through CORS. Reads check only the requested ID for expiry. Registration prunes expired entries before enforcing capacity. Restarting the server clears all endpoints.

Registration returns `400 INVALID_INPUT` if the largest possible generated payload would exceed 100 KiB when submitted for validation. The estimate includes the endpoint ID, compact JSON syntax, UTF-8 encoding and escaped values. A request body already exceeding 100 KiB returns 413.

`POST /api/mock/validate` accepts `{ endpointId, payload }` and returns `{ success, valid, mismatches, truncated, latencyMs, hits }`. For flat schemas, payloads must be arrays of the registered count. Missing fields, extra fields, type/format mismatches and invalid enum members are reported with paths. The flat validator checks up to 100 rows and reports up to 200 mismatches. The `truncated` flag indicates omitted rows or diagnostics. A length mismatch returns the expected and observed counts as strings. Nested contracts add `warnings` and share the 200-entry limit between mismatches and warnings. Allowed additions do not trigger truncation in validation. IDs are random UUIDs. These temporary endpoints have no user accounts or persistence and are intended for local development. Metadata and registry state are process-local.

Offline substitutions are explicit. Native crypto-based generators replace unavailable Faker. The bounded SVG renderer accepts the generated LR/TD Mermaid node/edge subset, displays labels as escaped text, and falls back to source through an error boundary for unsupported input. It is not a full Mermaid.js engine. Markdown preview supports headings, paragraphs and fenced code as text without executing HTML. Export preserves Markdown source and diagram syntax. Browser print supplies the PDF flow.

---

## 5. Phased Delivery Plan

| Phase                          | Timeline               | What to Build                                                                                                                                                                      |
| :----------------------------- | :--------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Phase 1: Workshop MVP**      | 90-Minute Session      | Unified React sidebar shell, Node.js `/api/analyze` router (`USE_MOCK_AI=true`), **Module 1 (Code Security Auditor)**, and **Module 2 (Log Root-Cause Analyzer)**.                 |
| **Phase 2: Contest Expansion** | Week 1–2 Post-Workshop | **Module 3 (README & Mermaid Diagram Generator)** using GitHub's public REST API (`/api/github/*`) and **Module 4 (Resume vs. JD Matcher)**, plus cross-module pipelines.          |
| **Phase 3: Polish & Testing**  | Week 3–4 Post-Workshop | **Module 5 (Instant API Mock Server)** using `@faker-js/faker` (`/api/mock/*`), export-to-Markdown/PDF buttons, automated Vitest unit & integration tests, and deployment configs. |
