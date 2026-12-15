import React, { useRef, useState } from 'react'
import { REQUEST_LIMIT_BYTES } from '../../../shared/limits.js'
import { API_BASE, api } from '../api.js'
import { modules } from '../../../shared/samples.js'
import { InputPanel } from '../components/InputPanel.jsx'
import { Expiry, MockSettings } from '../components/MockSettings.jsx'
import { CopyButton } from '../components/Controls.jsx'
import { Changes } from '../components/Changes.jsx'
import { parseInput } from '../services/compatibility.js'
const bytes = (value) => new TextEncoder().encode(value).length
function validationBody(endpointId, sample) {
  const body = { endpointId, payload: parseInput(sample, 'Sample response') }
  if (bytes(JSON.stringify(body)) > REQUEST_LIMIT_BYTES)
    throw new Error('Validation request exceeds 100 KiB. Use a smaller response.')
  return body
}
export function ApiMocker({ pendingMock, dismissMock }) {
  const [config, setConfig] = useState(modules['api-mocker'].sample)
  const [endpoint, setEndpoint] = useState(null)
  const [result, setResult] = useState(null)
  const [sample, setSample] = useState('')
  const [handoff, setHandoff] = useState(null)
  const [edited, setEdited] = useState(false)
  function editConfig(value, settingsOnly = false) {
    setConfig(value)
    if (!settingsOnly) setHandoff(null)
    setError('')
  }
  function useProposed() {
    try {
      validationBody(endpoint.endpointId, endpoint.comparison.proposed)
      if (edited && sample && !window.confirm('Replace your edited sample response?')) return
      editSample(endpoint.comparison.proposed)
    } catch (cause) {
      setError(cause.message)
    }
  }
  const sampleRevision = useRef(0)
  const [validation, setValidation] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  function editSample(value, manual = false) {
    setEdited(manual)
    sampleRevision.current += 1
    setSample(value)
    setValidation(null)
    setError('')
  }
  async function run(operation) {
    setError('')
    setBusy(true)
    try {
      await operation()
    } catch (cause) {
      setError(cause.message)
    } finally {
      setBusy(false)
    }
  }
  function register(event) {
    event.preventDefault()
    if (pendingMock || busy) return
    if (
      edited &&
      sample &&
      !window.confirm('Registering will clear your edited response. Continue?')
    )
      return
    const revision = sampleRevision.current
    run(async () => {
      const body = parseInput(config, 'Configuration')
      if (bytes(JSON.stringify(body)) > REQUEST_LIMIT_BYTES)
        throw new Error('Configuration exceeds 100 KiB.')
      const next = await api('/api/mock/register', { method: 'POST', body })
      setEndpoint({ ...next, method: body.method || 'GET', comparison: handoff })
      setValidation(null)
      setResult(null)
      if (revision === sampleRevision.current) editSample('')
    })
  }
  function invoke() {
    if (
      edited &&
      sample &&
      !window.confirm('Replace your edited sample with the endpoint response?')
    )
      return
    run(async () => {
      const revision = sampleRevision.current
      const start = performance.now()
      const response = await fetch(`${API_BASE}${endpoint.url}`, {
        method: endpoint.method,
        signal: AbortSignal.timeout(10000),
      })
      const payload = await response.json()
      if (!response.headers.has('x-mock-hits') && payload.success === false && payload.error) {
        if (payload.error.code === 'NOT_FOUND') setEndpoint(null)
        throw new Error(payload.error.message)
      }
      setResult({
        status: response.status,
        latencyMs: Math.round(performance.now() - start),
        hits: response.headers.get('x-mock-hits'),
        payload,
      })
      if (revision === sampleRevision.current) {
        const pretty = JSON.stringify(payload, null, 2)
        editSample(bytes(pretty) <= REQUEST_LIMIT_BYTES ? pretty : JSON.stringify(payload))
      }
    })
  }
  function validate() {
    run(async () => {
      const revision = sampleRevision.current
      setValidation(null)
      try {
        const verdict = await api('/api/mock/validate', {
          method: 'POST',
          body: validationBody(endpoint.endpointId, sample),
        })
        if (revision === sampleRevision.current) setValidation(verdict)
      } catch (cause) {
        if (revision === sampleRevision.current) throw cause
      }
    })
  }
  return (
    <>
      <section className="intro">
        <p>{modules['api-mocker'].description}</p>
        <button
          disabled={busy}
          onClick={() => {
            if (
              config === modules['api-mocker'].sample ||
              window.confirm('Replace the current configuration?')
            )
              editConfig(modules['api-mocker'].sample)
          }}
        >
          Load sample data
        </button>
      </section>
      <div className="workspace-grid">
        <form className="panel" onSubmit={register}>
          <h2>
            <span className="step">01</span> Configure endpoint
          </h2>
          {pendingMock && (
            <div className="notice" role="status">
              Replace the configuration draft with the previous response shape? Register it to
              create a new endpoint.
              <div className="actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setConfig(pendingMock.config)
                    setHandoff(pendingMock)
                    setError('')
                    dismissMock()
                  }}
                >
                  Use response shape
                </button>
                <button type="button" onClick={dismissMock}>
                  Keep current configuration
                </button>
              </div>
            </div>
          )}
          {handoff && endpoint?.comparison !== handoff && (
            <p role="status">
              Previous response shape loaded. Register it to test the paired proposal.
            </p>
          )}
          <MockSettings config={config} onChange={editConfig} disabled={busy} />
          <InputPanel
            readOnly={busy}
            label="JSON configuration"
            value={config}
            onChange={editConfig}
            maxLength={1048576}
            required
          />
          <p className="notice">
            Use a flat schema with uuid, fullName, email, string, number, boolean, date or enum
            fields. For nested JSON, replace schema and count with an example object or array.
            Examples use placeholder values. Endpoints expire after 30 minutes.
          </p>
          <button className="primary-button" disabled={busy || !!pendingMock}>
            Register endpoint
          </button>
        </form>
        <section className="panel">
          <h2>
            <span className="step">02</span> Generate response
          </h2>
          {busy && <p role="status">Working…</p>}
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
          {!endpoint && <p>Register an endpoint to test it.</p>}
          {endpoint && (
            <>
              <div className="actions">
                <strong className="added">{endpoint.method}</strong>
                <Expiry key={endpoint.endpointId} at={endpoint.expiresAt} />
                <CopyButton text={API_BASE + endpoint.url} label="Copy endpoint URL" />
              </div>
              <code className="endpoint-url">
                {API_BASE}
                {endpoint.url}
              </code>

              <div className="actions">
                <button disabled={busy} onClick={invoke}>
                  Call endpoint
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    window.confirm(
                      'Delete this endpoint and clear the test response? Its URL will stop working.',
                    ) &&
                    run(async () => {
                      await api(`/api/mock/${endpoint.endpointId}`, { method: 'DELETE' })
                      setEndpoint(null)
                      setResult(null)
                      editSample('')
                      setHandoff(null)
                    })
                  }
                >
                  Delete endpoint
                </button>
              </div>
              {result && (
                <>
                  <p role="status">
                    HTTP {result.status} · {result.latencyMs} ms · {result.hits} hits
                  </p>
                  <details>
                    <summary>Generated payload</summary>
                    <pre>{JSON.stringify(result.payload, null, 2)}</pre>
                  </details>
                </>
              )}
              <h2>
                <span className="step">03</span> Validate contract
              </h2>
              {endpoint.comparison && !pendingMock && endpoint.comparison === handoff && (
                <div className="notice">
                  <p>
                    The proposed response from this comparison includes original values. Review it
                    here before sending it to the server with Validate contract.
                  </p>
                  <button disabled={busy} onClick={useProposed}>
                    Use proposed response
                  </button>
                </div>
              )}
              <InputPanel
                label="Sample response JSON"
                value={sample}
                onChange={(value) => editSample(value, true)}
                maxLength={1048576}
              />
              <button
                className="primary-button"
                disabled={busy || !sample.trim()}
                onClick={validate}
              >
                Validate contract
              </button>
              {validation && (
                <div role="status">
                  <p>
                    {validation.valid
                      ? validation.warnings?.length
                        ? 'Contract needs review'
                        : 'Contract passed'
                      : 'Contract mismatches found'}{' '}
                    · {validation.latencyMs} ms
                  </p>
                  <Changes
                    validation
                    rows={[...validation.mismatches, ...(validation.warnings ?? [])]}
                  />
                  {validation.truncated && <p>Showing up to 200 changes.</p>}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  )
}
