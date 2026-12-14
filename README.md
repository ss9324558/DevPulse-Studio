# DevPulse Studio

**Will this API change break the frontend?** DevPulse Studio helps developers answer that question before merging a pull request. Compare two JSON responses, see which fields changed, and turn the previous response into a runnable regression test and a temporary mock endpoint.

Built with Codex for the GeeksforGeeks Build with Codex project. The sample walkthrough runs locally without AI credentials or a GitHub account.

[Judge walkthrough](#try-the-comparison-workflow) · [How we used Codex](#how-we-used-codex) · [Verification results](#verification) · [Build evidence](./codex_evidence.md)

## The problem in one response

A backend team adds `fullName` to a customer profile. The endpoint still returns HTTP 200, but an existing checkout page reads `user.name` and `user.email`. The new response dropped both fields. It also changed the ID from a number to a string, so a strict comparison such as `user.id === 101` now fails.

The built-in sample produces this report.

| Field                  | Previous | Proposed | Impact          |
| ---------------------- | -------- | -------- | --------------- |
| `$.user.id`            | Number   | String   | Potential break |
| `$.user.name`          | String   | Missing  | Potential break |
| `$.user.email`         | String   | Missing  | Potential break |
| `$.user.fullName`      | Missing  | String   | Added           |
| `$.orders[*].currency` | Missing  | String   | Added           |

A developer can keep both additions and restore the three expectations the checkout page relies on. The same check can then run against future responses.

## Quick start

Use Node.js 24 LTS and npm 11, the versions used for verification. From the repository root, run

```bash
npm ci
npm run dev
```

Open [DevPulse Studio](http://localhost:5173). The Express API runs on port 5000. [Check API health](http://localhost:5000/api/health).

The default configuration uses deterministic mock analysis. After dependencies are installed, the sample walkthrough needs only the local client and server. For the recovered offline npm cache, see [sandbox setup](./docs/npm-cache.md).

## Try the comparison workflow

### 1. Find the break

In **API Compatibility**, choose **Load sample data** and **Compare responses**. Expect **3 potential breaks and 2 additions**. Expand **Inferred baseline schema** to see which fields the previous response supplied. Download the JSON Schema or Markdown report for review.

### 2. Reproduce it with a mock

Copy the **Proposed response** JSON. Choose **Mock previous response** → **Use response shape** → **Register endpoint**.

- Choose **Call endpoint**, then **Validate contract**. The generated placeholder response should show **Contract passed**.
- Replace **Sample response JSON** with the proposed JSON and validate again. **Contract mismatches found** identifies the three affected paths.

### 3. Prove the fix with a test

Return to **API Compatibility** and choose **Download regression test**. Save the proposed JSON as `response.json` beside `compatibility.test.mjs`. Run this command in that directory.

```bash
node --test compatibility.test.mjs
```

The first run should fail. Replace the contents of `response.json` with this compatible revision and run the same command again.

```json
{
  "user": {
    "id": 101,
    "name": "Avery",
    "email": "avery@example.com",
    "fullName": "Avery"
  },
  "orders": [{ "id": 17, "total": 49.99, "currency": "USD" }]
}
```

**The test should pass with both new fields still present.** The downloaded test uses Node's built-in test runner and can run independently of DevPulse.

## Review a pull request or an incident

| Tool                 | What to try                                                                    | What to look for                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| **Change Impact**    | Choose **Load sample data** → **Load sample changes**.                         | Two changed paths match the graph, three other files may be affected, and the README sits outside the map.              |
| **Log Analyzer**     | Choose **Load sample data** → **Analyze input**.                               | Three error lines form two groups. The repeated timeout ranks first despite different request IDs.                      |
| **README Generator** | Load the sample repository, select a file and choose **Audit selected files**. | The selected source opens in Code Auditor. The generator also exports a documentation draft and Mermaid diagram source. |
| **Code Auditor**     | Compare **Load sample data** with **Load safe sample**.                        | The rule-based report explains which supported patterns matched.                                                        |
| **Resume Matcher**   | Load the sample and analyze the resume against the job description.            | The result lists recognized matches and missing skills alongside an editable bullet template.                           |

For a real pull request, run `npm run codegraph -- /path/to/project` from DevPulse. Open the resulting `.cache/codegraph.json` in **Change Impact** and paste a public GitHub pull request URL. Choose **Fetch changed files** and load any remaining pages. Use a map from the corresponding repository and revision. The static scanner follows relative JavaScript and TypeScript imports. Aliases and computed imports can leave gaps.

For a larger incident, open **Group repeated errors in a local log file** in Log Analyzer. A text or JSON Lines file up to 1 MiB stays in the browser. Review a representative line before submitting the editor contents for analysis.

## How we used Codex

We used Codex to reproduce a limitation in DevPulse's own contract tester. The first version required arrays and rejected the nested sections returned by our log analysis API. It also flagged an added health field and a changed field type as mismatches.

We used those cases to build a shared comparison engine for the React client, Express mock server and generated Node test. We then checked the fix against our own `/api/health` response. Adding `analysisAvailable` passed. Changing `mockMode` from a boolean to a string failed at `$.mockMode`.

[Original findings](./codex_evidence.md#2026-12-14--developer-workflow-assessment) · [Implementation and verification](./codex_evidence.md#2026-12-14--api-compatibility-and-dependency-impact) · [Comparison engine](./shared/contracts.js) · [Regression cases](./server/tests/contracts.test.js)

## Verification

| Run from the repository root      | Recorded local result                                                                                                                  |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run verify`                  | 171 tests passed across 12 files, including 50 synthetic response pairs. Vite built 52 modules.                                        |
| `npm run benchmark:compatibility` | Two 1 MiB inputs with 12,000 orders each. Both planted changes were detected in all 10 runs. Median Node processing time was 59.11 ms. |
| `npm run benchmark:mock`          | 3,600 in-process calls across 36 workload combinations. Every hit count matched.                                                       |
| `npm run codegraph`               | 38 application nodes, 61 local imports and zero unresolved imports.                                                                    |
| `npm run format:check`            | Prettier formatting passed.                                                                                                            |

The benchmarks measure local computation. We exercised the production client in jsdom with Express and simulated GitHub responses. Real-browser rendering, PDF layout, live GitHub calls, TCP transport and developer time savings remain unverified. The [build log](./codex_evidence.md) records the checks and environment limits.

For the optional TCP check on a machine that allows local listeners, run `DEVPULSE_TEST_TRANSPORT=http npm test` in Bash. Use `npm run format` to apply the project's Prettier style.

## Scope and data handling

- **Comparison** runs in the browser for inputs up to 1 MiB each. Fields seen in every baseline object at a path are treated as required. One example can overstate required fields. Empty arrays leave item types uncertain. The check ignores array order, length and scalar value changes.
- **API Mocker** transfers field names and placeholder values from the comparison. Registration and validation each accept up to 100 KiB. Temporary endpoints live in server memory for 30 minutes or until deletion or restart.
- **Analysis** uses deterministic rules and templates for Code Auditor, Log Analyzer, README Generator and Resume Matcher. Live Gemini and Groq adapters are unavailable. The diagram preview supports a limited Mermaid flowchart subset.

[Architecture and API contracts](./DESIGN.md) · [Build progress](./docs/build-progress.md) · [Contributor instructions](./AGENT.md) · [Local tooling](./docs/mcp-local.md)
