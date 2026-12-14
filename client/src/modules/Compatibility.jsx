import React, { useState } from 'react'
import { modules } from '../../../shared/samples.js'
import {
  compareResponses,
  compatibilityReport,
  exampleConfig,
  jsonSchema,
  regressionTest,
} from '../services/compatibility.js'
import { downloadFile } from '../services/export.js'

const definition = modules['api-compare']
const impactLabels = { breaking: 'Potential break', review: 'Review', added: 'Added' }

function SchemaPreview({ baseline }) {
  const [open, setOpen] = useState(false)
  const serialize = () => JSON.stringify(jsonSchema(baseline), null, 2)
  return (
    <details className="no-print" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Inferred baseline schema</summary>
      {open && (
        <>
          <pre>{serialize()}</pre>
          <button
            onClick={() => downloadFile('baseline.schema.json', serialize(), 'application/json')}
          >
            Download JSON Schema
          </button>
        </>
      )}
    </details>
  )
}

export function Compatibility({ onMock }) {
  const [previous, setPrevious] = useState('')
  const [proposed, setProposed] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  function update(before, after) {
    setPrevious(before)
    setProposed(after)
    setResult(null)
    setError('')
  }
  function compare(event) {
    event.preventDefault()
    try {
      setResult(compareResponses(previous, proposed))
      setError('')
    } catch (cause) {
      setError(cause.message)
    }
  }
  function prepareMock() {
    try {
      onMock(exampleConfig(result.original))
      setError('')
    } catch (cause) {
      setError(cause.message)
    }
  }
  return (
    <section className="compatibility">
      <div className="intro no-print">
        <p>{definition.description}</p>
        <div className="actions">
          <button onClick={() => update(definition.sample, definition.secondarySample)}>
            Load sample data
          </button>
          <button onClick={() => update('', '')}>Clear</button>
        </div>
      </div>
      <form className="panel no-print" onSubmit={compare}>
        <div className="workspace-grid">
          <label>
            Previous response
            <textarea
              spellCheck="false"
              value={previous}
              onChange={(event) => update(event.target.value, proposed)}
              placeholder='{"user": {"id": 101}}'
              required
            />
          </label>
          <label>
            Proposed response
            <textarea
              spellCheck="false"
              value={proposed}
              onChange={(event) => update(previous, event.target.value)}
              placeholder='{"user": {"id": "101"}}'
              required
            />
          </label>
        </div>
        <div className="compare-actions">
          <span>JSON · Up to 1 MiB per response</span>
          <button className="primary-button" disabled={!previous.trim() || !proposed.trim()}>
            Compare responses
          </button>
        </div>
      </form>
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
      {result && (
        <section className="panel compatibility-result">
          <h2 role="status">
            {result.totals.breaking
              ? 'Potential breaking changes'
              : result.totals.review
                ? 'Review the response shape'
                : 'No breaking changes detected'}
          </h2>
          <div className="impact-summary">
            {Object.entries(impactLabels).map(([impact, label]) => (
              <span className={impact} key={impact}>
                {label} · {result.totals[impact]}
              </span>
            ))}
          </div>
          <p>
            Fields seen in every baseline object at a path are treated as required. Array order,
            length and scalar values are ignored.
          </p>
          {result.changes.length > 0 && (
            <div className="changes-table">
              <table>
                <thead>
                  <tr>
                    <th>Field</th>
                    <th>Change</th>
                    <th>Previous</th>
                    <th>Proposed</th>
                    <th>Impact</th>
                  </tr>
                </thead>
                <tbody>
                  {result.changes.map((change) => (
                    <tr key={change.path + '/' + change.reason}>
                      <td>
                        <code>{change.path}</code>
                      </td>
                      <td>{change.reason}</td>
                      <td>{change.before}</td>
                      <td>{change.after}</td>
                      <td className={change.impact}>{impactLabels[change.impact]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {result.truncated && <p>Showing the first 200 changes by impact.</p>}
          <SchemaPreview baseline={result.baseline} />
          <div className="actions no-print">
            <button
              onClick={() =>
                downloadFile('compatibility.md', compatibilityReport(result), 'text/markdown')
              }
            >
              Download report
            </button>
            <button
              onClick={() =>
                downloadFile(
                  'compatibility.test.mjs',
                  regressionTest(result.baseline),
                  'text/javascript',
                )
              }
            >
              Download regression test
            </button>
            <button onClick={prepareMock}>Mock previous response</button>
          </div>
          <p className="no-print">
            Save the new response as <code>response.json</code> beside the test and run{' '}
            <code>node --test compatibility.test.mjs</code>. Exports and mocks keep field names and
            omit original scalar values.
          </p>
        </section>
      )}
    </section>
  )
}
