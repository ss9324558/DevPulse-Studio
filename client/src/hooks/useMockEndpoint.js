import { useRef, useState } from 'react'
import { REQUEST_LIMIT_BYTES } from '../../../shared/limits.js'
import { modules } from '../../../shared/samples.js'
import { api, API_BASE } from '../api.js'
import { bytes, parseInput, checkRequestSize } from '../services/jsonInput.js'

function validationBody(endpointId, sample) {
  const payload = parseInput(sample, 'Sample response')
  return checkRequestSize({ endpointId, payload }, 'Validation request')
}

export function useMockEndpoint(pendingMock, dismissMock) {
  const [config, setConfig] = useState(modules['api-mocker'].sample)
  const [endpoint, setEndpoint] = useState(null)
  const [result, setResult] = useState(null)
  const [sample, setSample] = useState('')
  const [handoff, setHandoff] = useState(null)
  const [edited, setEdited] = useState(false)
  const sampleRevision = useRef(0)
  const [validation, setValidation] = useState(null)
  const [error, setError] = useState('')
  const [operation, setOperation] = useState(null)
  const busy = operation !== null
  const deleting = operation === 'delete'

  // The pairing belongs to the accepted configuration. Changing transport
  // settings keeps it valid. Editing the raw schema invalidates it.
  function acceptHandoff() {
    setConfig(pendingMock.config)
    setHandoff(pendingMock)
    setError('')
    dismissMock()
  }

  function editConfig(value, { settingsOnly = false } = {}) {
    setConfig(value)
    if (!settingsOnly) setHandoff(null)
    setError('')
  }

  function loadProposed() {
    try {
      validationBody(endpoint.endpointId, endpoint.comparison.proposed)
      if (edited && sample && !window.confirm('Replace your edited sample response?')) return
      editSample(endpoint.comparison.proposed)
    } catch (cause) {
      setError(cause.message)
    }
  }

  // A response may arrive after the user has started editing. Only the
  // revision that initiated the request can replace the text or its verdict.
  function editSample(value, manual = false) {
    setEdited(manual)
    sampleRevision.current += 1
    setSample(value)
    setValidation(null)
    setError('')
  }

  async function run(name, execute) {
    setError('')
    setOperation(name)
    try {
      await execute()
    } catch (cause) {
      setError(cause.message)
    } finally {
      setOperation(null)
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
    run('register', async () => {
      const body = checkRequestSize(parseInput(config, 'Configuration'), 'Configuration')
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
    run('invoke', async () => {
      const revision = sampleRevision.current
      const start = performance.now()
      const response = await fetch(`${API_BASE}${endpoint.url}`, {
        method: endpoint.method,
        signal: AbortSignal.timeout(10000),
      })
      const payload = await response.json()
      // Generated HTTP errors are legitimate mock results. The server sets
      // the hit header only for a successful endpoint invocation.
      if (!response.headers.has('x-mock-hits') && payload?.success === false && payload.error) {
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
    run('validate', async () => {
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

  function remove() {
    if (
      !window.confirm(
        'Delete this endpoint and clear the test response? Its URL will stop working.',
      )
    )
      return
    run('delete', async () => {
      await api('/api/mock/' + endpoint.endpointId, { method: 'DELETE' })
      setEndpoint(null)
      setResult(null)
      editSample('')
      // An accepted replacement can be waiting while the old endpoint is removed.
      if (handoff === endpoint.comparison) setHandoff(null)
    })
  }
  return {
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
  }
}
