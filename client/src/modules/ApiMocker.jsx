import React, { useRef, useState } from 'react'
import { REQUEST_LIMIT_BYTES } from '../../../shared/limits.js'
import { API_BASE, api } from '../api.js'
import { modules } from '../../../shared/samples.js'
import { InputPanel } from '../components/InputPanel.jsx'
export function ApiMocker({ pendingMock, dismissMock }) {
  const [config, setConfig] = useState(modules['api-mocker'].sample)
  const [endpoint, setEndpoint] = useState(null)
  const [result, setResult] = useState(null)
  const [sample, setSample] = useState('')
  const sampleRevision = useRef(0)
  const [validation, setValidation] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  function editSample(value) {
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
    run(async () => {
      const body = JSON.parse(config)
      const next = await api('/api/mock/register', { method: 'POST', body })
      setEndpoint({ ...next, method: body.method || 'GET' })
      setResult(null)
      editSample('')
    })
  }
  function invoke() {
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
        editSample(pretty.length <= REQUEST_LIMIT_BYTES ? pretty : JSON.stringify(payload))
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
          body: { endpointId: endpoint.endpointId, payload: JSON.parse(sample) },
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
        <button onClick={() => setConfig(modules['api-mocker'].sample)}>Load sample data</button>
      </section>
      <div className="workspace-grid">
        <form className="panel" onSubmit={register}>
          <h2>Endpoint configuration</h2>
          {pendingMock && (
            <div className="notice" role="status">
              Replace the configuration draft with the previous response shape? Register it to
              create a new endpoint.
              <div className="actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setConfig(pendingMock)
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
          <InputPanel
            label="JSON configuration"
            value={config}
            onChange={setConfig}
            maxLength={REQUEST_LIMIT_BYTES}
            required
          />
          <p className="notice">
            Use a flat schema with uuid, fullName, email, string, number, boolean, date or enum
            fields. For nested JSON, replace schema and count with an example object or array.
            Examples use placeholder values. Endpoints expire after 30 minutes.
          </p>
          <button className="primary-button" disabled={busy}>
            Register endpoint
          </button>
        </form>
        <section className="panel">
          <h2>Contract tester</h2>
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
          {!endpoint && <p>Register an endpoint to test it.</p>}
          {endpoint && (
            <>
              <code className="endpoint-url">
                {API_BASE}
                {endpoint.url}
              </code>
              <p>Expires {new Date(endpoint.expiresAt).toLocaleString()}</p>
              <div className="actions">
                <button disabled={busy} onClick={invoke}>
                  Call endpoint
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api(`/api/mock/${endpoint.endpointId}`, { method: 'DELETE' })
                      setEndpoint(null)
                      setResult(null)
                      setValidation(null)
                    })
                  }
                >
                  Delete endpoint
                </button>
              </div>
              {result && (
                <>
                  <p>
                    HTTP {result.status} · {result.latencyMs} ms · {result.hits} hits
                  </p>
                  <pre>{JSON.stringify(result.payload, null, 2)}</pre>
                </>
              )}
              <InputPanel
                label="Sample response JSON"
                value={sample}
                onChange={editSample}
                maxLength={REQUEST_LIMIT_BYTES}
              />
              <button disabled={busy || !sample.trim()} onClick={validate}>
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
                  <pre>{JSON.stringify(validation.mismatches, null, 2)}</pre>
                  {!!validation.warnings?.length && (
                    <pre>{JSON.stringify(validation.warnings, null, 2)}</pre>
                  )}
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
