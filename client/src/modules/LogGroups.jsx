import React, { useState } from 'react'
import { groupLogErrors } from '../../../shared/logs.js'

export function LogGroups({ onSelect }) {
  const [groups, setGroups] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function read(event) {
    const file = event.target.files[0]
    if (!file) return
    event.target.value = ''
    setBusy(true)
    setError('')
    setGroups(null)
    try {
      if (file.size > 1024 * 1024) throw new Error('Choose a text log up to 1 MiB.')
      const text = await file.text()
      if (text.includes('\0')) throw new Error('Choose a plain text log.')
      setGroups(groupLogErrors(text))
    } catch (cause) {
      setError(cause.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="repo-panel no-print">
      <summary>Group repeated errors in a local log file</summary>
      <p className="notice">
        The file stays in this tab. Select one line to replace the editor input, review it and run
        analysis.
      </p>
      <label>
        Text log up to 1 MiB
        <input type="file" accept=".txt,.log,.jsonl,text/plain" disabled={busy} onChange={read} />
      </label>
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
      {groups && (
        <>
          <p role="status">
            {groups.count} error lines · {groups.distinct} groups
            {groups.distinct > 10 && ' · Showing the top 10'}
          </p>
          {groups.top.map((group) => (
            <div className="finding" key={group.firstLine}>
              <h3>
                {group.count}× · First line {group.firstLine} · Last line {group.lastLine}
              </h3>
              <pre>
                {group.message.length > 240 ? group.message.slice(0, 240) + '…' : group.message}
              </pre>
              {group.message.length <= 30000 ? (
                <button onClick={() => onSelect(group.message)}>
                  Replace input with line {group.firstLine}
                </button>
              ) : (
                <p>Line exceeds the 30,000 character editor limit.</p>
              )}
            </div>
          ))}
        </>
      )}
    </details>
  )
}
