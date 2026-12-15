import React, { useState } from 'react'
import { modules } from '../../../shared/samples.js'
import { Dialog, Icon } from './Controls.jsx'

export const groups = {
  Verification: ['api-compare', 'api-mocker', 'change-impact'],
  Analysis: ['code-auditor', 'log-analyzer', 'readme-gen'],
  Career: ['resume-matcher'],
}
export function Navigation({ active, select, mode, compact, toggle, drawer = false }) {
  function item(key, label) {
    return (
      <button
        key={key}
        className="nav-item"
        aria-current={active === key ? 'page' : undefined}
        title={label}
        aria-label={key === 'settings' ? 'Open provider settings' : label}
        onClick={() => select(key)}
      >
        <Icon name={key} />
        <span>{label}</span>
      </button>
    )
  }
  return (
    <>
      <div className="brand">
        <span className="brand-mark">
          <Icon name="log-analyzer" />
        </span>
        <strong>
          DevPulse <span>Studio</span>
        </strong>
      </div>
      <nav aria-label="Modules">
        {Object.entries(groups).map(([group, keys]) => (
          <div key={group}>
            <p className="eyebrow">{group}</p>
            {keys.map((key) => item(key, modules[key].label))}
          </div>
        ))}
      </nav>
      <div className="sidebar-footer">
        {item('settings', 'Settings')}
        {item('help', 'Help & shortcuts')}
        <small title={'Analysis provider · ' + mode}>
          Analysis provider · <span>{mode}</span>
        </small>
        {drawer ? (
          <button onClick={() => select(null)}>Close menu</button>
        ) : (
          <button
            className="nav-item"
            aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            title={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={toggle}
          >
            <Icon name="collapse" />
            <span>Collapse sidebar</span>
          </button>
        )}
      </div>
    </>
  )
}

export function Commands({ select, help }) {
  const [query, setQuery] = useState('')
  const matches = [...Object.values(groups).flat(), 'settings', 'help']
    .map((key) => [
      key,
      modules[key]?.label ?? (key === 'settings' ? 'Provider settings' : 'Help & shortcuts'),
    ])
    .filter(([, label]) => label.toLowerCase().includes(query.trim().toLowerCase()))
  const title = help ? 'Help & shortcuts' : 'Jump to a tool'
  return (
    <Dialog title={title} onClose={() => select(null)}>
      <h2>{title}</h2>
      {help ? (
        <>
          <p>
            <kbd>Ctrl / ⌘ K</kbd> Find a tool
          </p>
          <p>
            <kbd>Ctrl / ⌘ Enter</kbd> Compare JSON in either response editor
          </p>
          <p>
            <kbd>Esc</kbd> Close a dialog
          </p>
          <p>
            Compare two responses locally, then download a test or register a placeholder mock. The
            local import map also works offline. Mock requests, public GitHub lookups and analysis
            require the API.
          </p>
          <p>Drafts last until you reload this tab. Remove secrets before sending input.</p>
        </>
      ) : (
        <>
          <input
            type="search"
            aria-label="Search tools"
            value={query}
            placeholder="Search tools and settings…"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matches.length) select(matches[0][0])
            }}
          />
          {matches.map(([key, label]) => (
            <button className="nav-item" key={key} onClick={() => select(key)}>
              <Icon name={key} />
              {label}
            </button>
          ))}
          {!matches.length && <p role="status">No matching tools.</p>}
        </>
      )}
      <button onClick={() => select(null)}>Close</button>
    </Dialog>
  )
}
