import React, { useState } from 'react'
import { Dialog } from './Controls.jsx'
import { readProviderSession, saveProviderSession } from '../services/providerSession.js'
export function SettingsModal({ onClose }) {
  const [session] = useState(readProviderSession)
  const [provider, setProvider] = useState(session.provider || 'gemini')
  const [key, setKey] = useState(session.key || '')
  const [error, setError] = useState(
    session.available ? '' : 'Session storage is unavailable in this browser.',
  )
  function save(event) {
    event.preventDefault()
    try {
      saveProviderSession(provider, key)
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
