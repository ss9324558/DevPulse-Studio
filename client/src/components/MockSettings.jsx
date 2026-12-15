import React, { useEffect, useState } from 'react'
import { MOCK_ROWS } from '../../../shared/limits.js'
import { stringifyRequest } from '../services/jsonInput.js'

export function Expiry({ at }) {
  const end = new Date(at).getTime()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (time >= end) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [end])
  const seconds = Math.max(0, Math.ceil((end - now) / 1000))
  return (
    <span>
      {seconds
        ? 'Expires in ' + Math.floor(seconds / 60) + 'm ' + (seconds % 60) + 's'
        : 'Expired · register a new endpoint'}
    </span>
  )
}
export function MockSettings({ config, onChange, disabled }) {
  const [error, setError] = useState('')
  useEffect(() => setError(''), [config])
  let data
  try {
    data = JSON.parse(config)
  } catch {
    return <p>Fix the JSON to use the form controls.</p>
  }
  if (!data || typeof data !== 'object' || Array.isArray(data))
    return <p>Enter a configuration object.</p>
  if (
    ['name', 'method', 'delayMs', 'count', 'statusCode'].some(
      (field) => data[field] != null && !['string', 'number'].includes(typeof data[field]),
    )
  )
    return <p>Check the name, method and numeric settings in the JSON configuration.</p>
  function update(field, value) {
    try {
      onChange(stringifyRequest({ ...data, [field]: value }, 'Configuration', 2), {
        settingsOnly: true,
      })
    } catch {
      setError('Check numeric values and nesting in the JSON configuration.')
    }
  }
  return (
    <fieldset disabled={disabled} className="config-fields">
      {error && <p role="alert">{error}</p>}
      <label>
        Name
        <input value={data.name ?? ''} onChange={(e) => update('name', e.target.value)} />
      </label>
      <label>
        Method
        <select value={data.method ?? 'GET'} onChange={(e) => update('method', e.target.value)}>
          {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((method) => (
            <option key={method}>{method}</option>
          ))}
        </select>
      </label>
      {[
        ['statusCode', 'HTTP status', 200, 200, 599],
        ['delayMs', 'Delay (ms)', 0, 0, 5000],
        ...('example' in data ? [] : [['count', 'Records', 1, 1, MOCK_ROWS]]),
      ].map(([field, label, fallback, min, max]) => (
        <label key={field}>
          {label}
          <input
            type="number"
            min={min}
            max={max}
            value={data[field] ?? fallback}
            onChange={(e) => update(field, e.target.value === '' ? '' : e.target.valueAsNumber)}
          />
        </label>
      ))}
    </fieldset>
  )
}
