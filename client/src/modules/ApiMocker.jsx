import React, { useState } from 'react'
import { API_BASE, api } from '../api.js'
import { modules } from '../../../shared/samples.js'
import { InputPanel } from '../components/InputPanel.jsx'
export function ApiMocker() {
  const [config, setConfig] = useState(modules['api-mocker'].sample)
  const [endpoint, setEndpoint] = useState(null)
  const [result, setResult] = useState(null)
  const [sample, setSample] = useState('')
  const [validation, setValidation] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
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
      const next = await api('/api/mock/register', { method: 'POST', body: JSON.parse(config) })
      setEndpoint({ ...next, method: JSON.parse(config).method || 'GET' })
      setResult(null)
      setSample('')
      setValidation(null)
    })
  }
  function invoke() {
    run(async () => {
      const start = performance.now()
      const response = await fetch(`${API_BASE}${endpoint.url}`, {
        method: endpoint.method,
        signal: AbortSignal.timeout(10000),
      })
      const payload = await response.json()
      if (!response.ok && payload.error?.code === 'NOT_FOUND') {
        setEndpoint(null)
        throw new Error(payload.error.message)
      }
      setResult({
        status: response.status,
        latencyMs: Math.round(performance.now() - start),
        hits: response.headers.get('x-mock-hits'),
        payload,
      })
      setSample(JSON.stringify(payload, null, 2))
      setValidation(null)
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
          <InputPanel label="JSON configuration" value={config} onChange={setConfig} required />
          <p className="notice">
            Flat fields support uuid, fullName, email, string, number, boolean, date, and arrays of
            enum values. Endpoints expire after 30 minutes.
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
              <InputPanel label="Sample response JSON" value={sample} onChange={setSample} />
              <button
                disabled={busy || !sample.trim()}
                onClick={() =>
                  run(async () =>
                    setValidation(
                      await api('/api/mock/validate', {
                        method: 'POST',
                        body: { endpointId: endpoint.endpointId, payload: JSON.parse(sample) },
                      }),
                    ),
                  )
                }
              >
                Validate contract
              </button>
              {validation && (
                <div role="status">
                  <p>
                    {validation.valid ? 'Contract passed' : 'Contract mismatches found'} ·{' '}
                    {validation.latencyMs} ms
                  </p>
                  <pre>{JSON.stringify(validation.mismatches, null, 2)}</pre>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  )
}
