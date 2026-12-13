# CODEX_EVIDENCE.md — Build Log & Reasoning Discipline

> **Purpose:** Tracks how AI reasoning effort is allocated across **DevPulse Studio**, records architectural trade-offs, and logs verified test/command outputs per milestone. Update this file whenever a stage transitions from `Planned` to `Verified`.

---

## 1. Reasoning Effort Allocation Matrix

| Reasoning Level | When to Use | Target Work |
| :--- | :--- | :--- |
| **High Reasoning** | Multi-file architecture, security boundaries, state/TTL management, and error-recovery contracts | System design, `aiService.js` fallback logic, `mockStore.js`, SSRF/BYOK security, Vitest edge-case suites |
| **Medium Reasoning** | Well-scoped feature modules, prompt engineering, and external REST integrations | Individual React modules, `/api/github/*` tree parsing, Mermaid/Markdown rendering |
| **Low / Fast Reasoning** | Repetitive UI styling, copy edits, sample data fixtures, and config boilerplate | Tailwind polish, `.env.example`, demo payload JSONs, README formatting |

---

## 2. Development Lifecycle & Verification Log

| **Stage / Phase** | **Scope & Deliverables** | **Reasoning Level** | **Status** | **Verification / Command Evidence** |
| :--- | :--- | :--- | :--- | :--- |
| **0. Architecture & Contracts** | Define `AGENT.md`, `DESIGN.md`, and `CODEX_EVIDENCE.md` with API schemas, phase plan, and security rules | **High** | `In Progress` | Specs aligned across all 3 docs; codebase scaffold pending |
| **Phase 1: Workshop MVP (90-Min)** | Unified React sidebar shell, `/api/health`, `/api/analyze` (`USE_MOCK_AI=true` + BYOK), **Module 1 (Code Security Auditor)**, and **Module 2 (Log Root-Cause Analyzer)** | **High** | `Planned` | Pending: One-click demo smoke test & `POST /api/analyze` mock check |
| **Phase 2: Contest Expansion (Weeks 1–2)** | **Module 3 (README & Mermaid Diagram Generator)** via GitHub public REST API (`/api/github/*`), **Module 4 (Resume vs. JD Matcher)**, and cross-module pipelines | **Medium** | `Planned` | Pending: SSRF URL validation test, public repo parse & ATS score check |
| **Phase 3: Polish & Testing (Weeks 3–4)** | **Module 5 (Instant API Mock Server)** using `@faker-js/faker` (`/api/mock/*`), export-to-Markdown/PDF buttons, and automated Vitest unit & integration tests | **High** | `Planned` | Pending: `npm test` (Vitest full suite), concurrent mock calls & `npm run build` |

---

## 3. Reusable Prompt Playbook
- **Prompt 1 (Scaffold & Contracts):**
  > Read `AGENT.md` and `DESIGN.md`. Scaffold `/client` (React 18 + Vite + Tailwind) and `/server` (Express ESM) with `/api/health`, unified `POST /api/analyze`, `USE_MOCK_AI=true` fallback, and the common JSON error envelope.
- **Prompt 2 (Security & Edge-Case Tests):**
  > Write Vitest + Supertest integration tests for `/api/analyze`, `/api/mock/*`, and `/api/github/*` covering valid payloads, empty/oversized inputs, malformed JSON, SSRF rejection on non-GitHub URLs, and rate-limit headers.
- **Prompt 3 (Cross-Module Refactoring):**
  > Extract shared loading, error normalization, clipboard copy, and "Load Sample Data" logic into `client/src/hooks/` and wire `WorkspaceContext.transferPayload` for Repo-to-Audit and Error-to-Patch pipelines.

---

## 4. Architectural Decisions (ADR-Lite)
1. **Mandatory `USE_MOCK_AI=true` Fallback:** Ensures workshops, automated CI, and live demos never fail due to missing API keys or upstream LLM quota limits.
2. **Session-Only BYOK (`sessionStorage` + `x-user-api-key`):** Lets users test with their own Gemini/Groq key without persisting secrets to disk, `localStorage`, or server logs.
3. **In-Memory TTL Store for Module 5 (`mockStore.js`):** Avoids database setup overhead for ephemeral mock endpoints while bounding memory via a 30-minute TTL and 100-endpoint cap.
4. **Unified `/api/analyze` Router:** Centralizes prompt templates, JSON-fence stripping, and response normalization across Modules 1, 2, 3, and 4.

---

## 5. Milestone Sign-Off Checklist
Before marking any stage `Verified` in Section 2, confirm:
- [ ] All new/modified backend routes have passing Vitest tests (`npm test`).
- [ ] `USE_MOCK_AI=true` works end-to-end with zero external API keys.
- [ ] Every module includes a working **"Load Sample Data"** button.
- [ ] No API keys or secrets are committed or exposed in `/client`.
