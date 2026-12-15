import React, { useState } from 'react'
import { Dialog } from './Controls.jsx'
export function SettingsModal({ onClose }) {
  const [provider, setProvider] = useState(sessionStorage.getItem('devpulse.provider') || 'gemini')
  const [key, setKey] = useState(sessionStorage.getItem('devpulse.key') || '')
  const [error, setError] = useState('')
  function save(event) {
    event.preventDefault()
    try {
      sessionStorage.setItem('devpulse.provider', provider)
      if (key) sessionStorage.setItem('devpulse.key', key)
      else sessionStorage.removeItem('devpulse.key')
      onClose()
    } catch {
      setError('Session storage is unavailable in this browser.')
    }
  }
  return (
    <Dialog title="Provider settings" onClose={onClose}>
      <form onSubmit={save}>
        <h2 id="settings-title">Provider settings</h2>
        <p>
          Keys stay in this browser tab session. Live adapters are not available in this release.
        </p>
        <label>
          Provider
          <select value={provider} onChange={(event) => setProvider(event.target.value)}>
            <option value="gemini">Gemini</option>
            <option value="groq">Groq</option>
          </select>
        </label>
        <label>
          Session API key
          <input
            type="password"
            autoComplete="off"
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="submit">Save session</button>
          <button type="button" onClick={() => setKey('')}>
            Clear key
          </button>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </form>
    </Dialog>
  )
}
