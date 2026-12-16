import React, { useState } from 'react'
import { modules } from '../../../shared/samples.js'
import {
  compareResponses,
  compatibilityReport,
  exampleConfig,
  jsonSchema,
  regressionTest,
} from '../services/compatibility.js'
import { Download, Icon } from '../components/Controls.jsx'
import { JsonEditor } from '../components/JsonEditor.jsx'
import { Changes, impacts } from '../components/Changes.jsx'

import { FieldImpact } from '../components/FieldImpact.jsx'
import { MAX_CHANGES } from '../../../shared/contracts.js'

const definition = modules['api-compare']
const revision = JSON.parse(definition.secondarySample)
revision.user = { ...JSON.parse(definition.sample).user, fullName: revision.user.fullName }
const fixed = JSON.stringify(revision, null, 2)

function Report({ result, prepareMock, revise, edit, expanded, demo }) {
  const [impact, setImpact] = useState(null)
  const [onlyReferenced, setOnlyReferenced] = useState(false)
  function updateImpact(next) {
    setImpact(next)
    setOnlyReferenced(false)
  }
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const [schema, setSchema] = useState(false)
  const heading = React.useRef(null)
  React.useEffect(() => heading.current.focus(), [result])
  const query = search.trim().toLowerCase()
  const rows = result.changes.filter(
    (row) =>
      (!onlyReferenced || impact?.byPath.get(row.path)?.count) &&
      (!filter || row.impact === filter) &&
      row.path.toLowerCase().includes(query),
  )
  const serialize = () => JSON.stringify(jsonSchema(result.baseline), null, 2)
  const status = result.totals.breaking ? 'breaking' : result.totals.review ? 'review' : 'added'
  return (
    <section className="panel compatibility-result">
      <div className="split">
        <h2 tabIndex={-1} ref={heading} role="status" className={status}>
          {status === 'breaking'
            ? 'Potential breaking changes'
            : status === 'review'
              ? 'Review the response shape'
              : 'No breaking changes detected'}
        </h2>
        <div className="actions no-print">
          {revise && (
            <button className="primary-button" onClick={revise}>
              Show compatible revision
            </button>
          )}
          <button aria-expanded={expanded} onClick={edit}>
            {expanded ? 'Hide editors' : 'Edit responses'}
          </button>
        </div>
      </div>
      <div className="split">
        <div className="actions">
          <button
            className="no-print"
            aria-pressed={!filter && !onlyReferenced}
            onClick={() => {
              setFilter('')
              setOnlyReferenced(false)
            }}
          >
            All
          </button>
          {Object.entries(impacts).map(([key, label]) => (
            <button
              key={key}
              className={key}
              aria-pressed={filter === key}
              onClick={() => setFilter(filter === key ? '' : key)}
            >
              {label} · {result.totals[key]}
            </button>
          ))}
          {!!impact?.scanned && (
            <button
              className="no-print"
              aria-pressed={onlyReferenced}
              onClick={() => setOnlyReferenced(!onlyReferenced)}
            >
              Referenced only
            </button>
          )}
        </div>
        <input
          type="search"
          className="no-print"
          aria-label="Search field paths"
          value={search}
          placeholder="Search field paths…"
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {result.truncated && (
        <p className="notice">
          Totals cover all changes. Search and filters cover the first {MAX_CHANGES} by impact.
        </p>
      )}
      {(filter || search || onlyReferenced) && (
        <small role="status">
          Showing {rows.length} of {result.changes.length} listed changes
        </small>
      )}
      {result.changes.some((change) => change.path !== '$') && (
        <FieldImpact demo={demo} changes={result.changes} impact={impact} onResult={updateImpact} />
      )}
      <Changes rows={rows} byPath={impact?.scanned ? impact.byPath : undefined} />
      {!rows.length && (
        <p>
          {result.changes.length
            ? 'No paths match these filters.'
            : 'Both responses have the same observed shape.'}
        </p>
      )}
      <p>
        Fields present in every baseline object at a path are treated as required. Array order,
        length and scalar values are ignored.
      </p>
      <div className="actions no-print">
        <Download
          primary={!revise}
          filename="compatibility.test.mjs"
          type="text/javascript"
          content={() => regressionTest(result.baseline)}
        >
          Download regression test
        </Download>
        <button onClick={prepareMock}>Mock previous response</button>
        <Download
          filename="compatibility.md"
          type="text/markdown"
          content={() => compatibilityReport(result, impact)}
        >
          Download report
        </Download>
        <button onClick={() => window.print()}>Print / PDF</button>
      </div>
      <p className="no-print">
        Save the proposed JSON as <code>response.json</code> beside the test and run{' '}
        <code>node --test compatibility.test.mjs</code>. Test and report exports include field names
        but omit original scalar values. After a field scan, the report includes filenames and
        locations.
      </p>
      <details className="no-print" onToggle={(event) => setSchema(event.currentTarget.open)}>
        <summary>Inferred baseline schema</summary>
        {schema && (
          <>
            <pre>{serialize()}</pre>
            <Download filename="baseline.schema.json" type="application/json" content={serialize}>
              Download JSON Schema
            </Download>
          </>
        )}
      </details>
    </section>
  )
}

export function Compatibility({ onMock }) {
  const [previous, setPrevious] = useState('')
  const [proposed, setProposed] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState(true)
  const [comparison, setComparison] = useState(0)
  const [pendingFiles, setPendingFiles] = useState(0)
  const reading = pendingFiles > 0
  function setReading(started) {
    setPendingFiles((count) => count + (started ? 1 : -1))
  }
  const empty = !previous && !proposed
  const demo =
    previous === definition.sample && [definition.secondarySample, fixed].includes(proposed)
  function update(before, after) {
    setPrevious(before)
    setProposed(after)
    setResult(null)
    setError('')
    setExpanded(true)
  }
  function replace(before, after) {
    if (!empty && !demo && !window.confirm('Discard your edited responses?')) return
    update(before, after)
  }
  function compare(before = previous, after = proposed) {
    if (reading) return
    update(before, after)
    try {
      setResult(compareResponses(before, after))
      setExpanded(false)
      setComparison((n) => n + 1)
    } catch (cause) {
      setError(cause.message)
    }
  }
  function prepareMock() {
    try {
      onMock(exampleConfig(result.original), proposed)
      setError('')
    } catch (cause) {
      setError(cause.message)
    }
  }
  return (
    <section className="compatibility">
      <div className="intro no-print">
        <p>
          Catch changes that could break your client. Both JSON responses stay in this tab during
          comparison.
        </p>
        <div className="actions">
          <button
            disabled={reading}
            onClick={() => replace(definition.sample, definition.secondarySample)}
          >
            Load sample data
          </button>
          {!empty && (
            <button disabled={reading} onClick={() => replace('', '')}>
              Clear
            </button>
          )}
        </div>
      </div>
      {empty && (
        <div className="demo-banner no-print">
          <div>
            <h2>Will the checkout still work?</h2>
            <p>Compare two versions of a customer API and see what changed.</p>
          </div>
          <button
            className="primary-button"
            disabled={reading}
            onClick={() => compare(definition.sample, definition.secondarySample)}
          >
            <Icon name="play" />
            Try sample comparison
          </button>
        </div>
      )}
      {result && (
        <Report
          key={comparison}
          demo={demo}
          result={result}
          prepareMock={prepareMock}
          expanded={expanded}
          edit={() => {
            setExpanded(!expanded)
            if (!expanded)
              requestAnimationFrame(() => document.querySelector('.json-editor textarea')?.focus())
          }}
          revise={demo && proposed !== fixed ? () => compare(previous, fixed) : null}
        />
      )}
      {error && !/^(Previous|Proposed) response/.test(error) && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      <form
        hidden={!expanded}
        className="no-print"
        onSubmit={(e) => {
          e.preventDefault()
          compare()
        }}
      >
        <div className="workspace-grid">
          {['Previous response', 'Proposed response'].map((label, i) => (
            <JsonEditor
              key={label}
              label={label}
              value={i ? proposed : previous}
              placeholder={i ? '{"user": {"id": "101"}}' : '{"user": {"id": 101}}'}
              onError={(message) => {
                setError(message)
                setResult(null)
              }}
              error={error.startsWith(label) ? error : ''}
              setReading={setReading}
              onChange={(value) => {
                if (i) setProposed(value)
                else setPrevious(value)
                setResult(null)
                setExpanded(true)
                setError('')
              }}
              onCompare={() => compare()}
            />
          ))}
        </div>
        <div className="compare-actions">
          <small>Ctrl / ⌘ + Enter to compare</small>
          <button
            className="primary-button"
            disabled={reading || !previous.trim() || !proposed.trim()}
          >
            <Icon name="api-compare" />
            Compare responses
          </button>
        </div>
      </form>
    </section>
  )
}
