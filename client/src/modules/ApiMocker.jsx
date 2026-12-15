import React from 'react'
import { LOCAL_JSON_BYTES, MOCK_ROWS } from '../../../shared/limits.js'
import { API_BASE } from '../api.js'
import { modules } from '../../../shared/samples.js'
import { InputPanel } from '../components/InputPanel.jsx'
import { Expiry, MockSettings } from '../components/MockSettings.jsx'
import { CopyButton } from '../components/Controls.jsx'
import { Changes } from '../components/Changes.jsx'
import { useMockEndpoint } from '../hooks/useMockEndpoint.js'
import { MAX_CHANGES } from '../../../shared/contracts.js'

export function ApiMocker({ pendingMock, dismissMock }) {
  const {
    config,
    editConfig,
    acceptHandoff,
    handoff,
    endpoint,
    register,
    invoke,
    remove,
    result,
    sample,
    editSample,
    loadProposed,
    validation,
    validate,
    busy,
    deleting,
    error,
  } = useMockEndpoint(pendingMock, dismissMock)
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
                <button type="button" disabled={busy} onClick={acceptHandoff}>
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
            maxLength={LOCAL_JSON_BYTES}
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
                <button disabled={busy} onClick={remove}>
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
                  <button disabled={busy} onClick={loadProposed}>
                    Use proposed response
                  </button>
                </div>
              )}
              <InputPanel
                label="Sample response JSON"
                readOnly={deleting}
                value={sample}
                onChange={(value) => editSample(value, true)}
                maxLength={LOCAL_JSON_BYTES}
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
                  {validation.truncated && (
                    <p>
                      Partial report. Validation displays up to {MAX_CHANGES} changes and checks up
                      to {MOCK_ROWS} rows for flat schemas.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  )
}
