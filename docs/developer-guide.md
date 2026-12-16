# DevPulse Studio developer guide

Start with the feature you want to change. Run workspace commands from the repository root. See [DESIGN.md](../DESIGN.md) for the request and response formats.

## Follow a feature through the code

| Area               | Entry point                                                                                                    | Where the decisions happen                                                                                                                                             | First tests to read                                                                                        |
| ------------------ | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| API Compatibility  | [Compatibility.jsx](../client/src/modules/Compatibility.jsx)                                                   | [JSON input](../client/src/services/jsonInput.js), [contract comparison](../shared/contracts.js), [exports](../client/src/services/compatibility.js)                   | [contracts.test.js](../server/tests/contracts.test.js)                                                     |
| API Mocker         | [ApiMocker.jsx](../client/src/modules/ApiMocker.jsx)                                                           | [Request lifecycle](../client/src/hooks/useMockEndpoint.js), [registry](../server/src/services/mockStore.js), [contract rules](../server/src/services/mockContract.js) | [mock.test.js](../server/tests/mock.test.js)                                                               |
| Change Impact      | [ChangeImpact.jsx](../client/src/modules/ChangeImpact.jsx)                                                     | [Import scanner](../scripts/import-map.mjs), [graph traversal](../shared/impact.js), [pagination](../client/src/components/GraphFiles.jsx)                             | [codegraph.test.js](../server/tests/codegraph.test.js), [impact.test.js](../server/tests/impact.test.js)   |
| Analysis tools     | [AnalysisPanel.jsx](../client/src/modules/AnalysisPanel.jsx)                                                   | [Request cancellation](../client/src/hooks/useAnalyze.js), [draft reducer](../client/src/context/workspace.js), [demo analyzers](../server/src/services/mockAi.js)     | [workspace.test.js](../server/tests/workspace.test.js), [modules.test.js](../server/tests/modules.test.js) |
| Public GitHub data | [RepoPanel.jsx](../client/src/modules/RepoPanel.jsx), [PullRequest.jsx](../client/src/modules/PullRequest.jsx) | [GitHub service](../server/src/services/githubService.js)                                                                                                              | [github.test.js](../server/tests/github.test.js)                                                           |

## Trace a field to frontend code

[FieldImpact.jsx](../client/src/components/FieldImpact.jsx) reads selected files and an optional snippet. A request counter prevents a delayed file read from repopulating a cleared result. The scanner imports [parseSource.js](../shared/parseSource.js), the same parser used for repository import maps.

[The field analyzer](../client/src/services/fieldImpact.js) indexes changed paths in a map. It visits each parsed file once and maintains a stack of scopes to resolve local aliases. For `const account = response.user`, the read `account.id` maps to `$.user.id`. A callback on `response.orders.map` binds its first parameter to `$.orders[*]`. This is a static approximation. It does not follow values across modules or prove endpoint identity. See [the regression tests](../server/tests/fieldImpact.test.js) for edge cases and export privacy.

## Rules worth preserving

### Compare every record

For a baseline of `[{"id":1,"name":"A"}, {"id":2}]`, the array item node records two objects. The field counters are two for `id` and one for `name`. A proposed item without `id` is a potential break. An absent `name` warrants review.

The contract tree uses a dictionary without a prototype for user-supplied keys. Type lists stay small because JSON has only six types. Comparison walks the observed tree and counts every change. Separate bounded arrays keep the most important 200 results even when additions appear first. The cost is linear in visited values and fields, plus path construction and output.

Keep [contracts.js](../shared/contracts.js) self-contained. Downloaded tests embed this file as source. When changing comparison behavior, check the browser report, nested mock validation and both exit codes of the exported Node test.

### Register once and validate many times

An endpoint ID indexes a process-local `Map`. A lookup checks one expiration time. Registration scans up to 100 entries to reclaim capacity. Each delayed request checks the entry again before incrementing its hit counter because a user may have deleted it during the delay.

A flat configuration compiles to a field `Map`. Each enum retains its ordered choices for generation and a `Set` for membership tests. A repeated value keeps its sampling weight. For R rows, F configured fields and K actual keys, validation takes O(R × F + K) expected work plus value checks. A nested example uses the same contract tree as comparison.

Use [shared limits](../shared/limits.js) for shared input sizes. Editor character counts and serialized UTF-8 request sizes are different. Validate the compact request including the endpoint ID. Keep the boundary test with multibyte text and escaped quotes.

### Trace a changed file

Run `npm run codegraph -- .` to index the repository, including tests and scripts. Run `npm run codegraph` to restore the application map. Both write ignored artifacts under `.cache/`. The scanner reads files as data and resolves relative paths against an index of discovered files. Parse failures appear under `unresolved` with the file and line. Check this list before relying on a partial map.

For `page.jsx → orders.js → api.js`, a change to `api.js` affects `orders.js` directly and `page.jsx` indirectly. The reverse adjacency map supplies the importers. An array with a moving cursor implements the breadth-first queue. Recording a distance before enqueueing prevents duplicate visits in diamonds and cycles. A pull request seeds one traversal with all matched files, including rename paths. Time and space are O(V + E) for V files and E unique imports. Paging limits the controls rendered at once and leaves the full graph available for traversal.

### Protect edits across asynchronous work

A draft revision identifies the text being analyzed. A request ID distinguishes retries of that revision. The reducer accepts a completion only while that request is active. A transfer replaces both inputs, so protect secondary notes even when the primary input is empty. A failed transfer leaves the existing report available.

The mock editor uses a separate sample revision. Start a validation, edit the sample and then resolve the old request in a test. Its verdict must stay hidden. A proposal remains associated with its accepted baseline until the configuration is replaced. Only explicit validation submits the proposal.

## Check a change

1. Add a small regression case next to the relevant tests. Use [the Express request helper](../server/tests/http.js) for routes and [the client interaction tests](../server/tests/client.test.jsx) for user flows.
2. Run `npm test` during development. Run `npm run format`, `npm run format:check` and `npm run verify` before sharing a change.
3. For hot paths, run `npm run benchmark:compatibility` and `npm run benchmark:mock`. Compare equivalent workloads on the same machine. The measurements exclude browser rendering.
4. Record observed results and any skipped checks in [codex_evidence.md](../codex_evidence.md). Keep real data and credentials out of fixtures and logs.
