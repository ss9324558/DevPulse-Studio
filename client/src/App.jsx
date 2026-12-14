import React, { useEffect, useState } from 'react'
import { modules } from '../../shared/samples.js'
import { health } from './api.js'
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext.jsx'
import { AnalysisPanel } from './modules/AnalysisPanel.jsx'
import { ApiMocker } from './modules/ApiMocker.jsx'
import { Compatibility } from './modules/Compatibility.jsx'
import { ChangeImpact } from './modules/ChangeImpact.jsx'
import { SettingsModal } from './components/SettingsModal.jsx'

function Dashboard() {
  const { state, dispatch } = useWorkspace()
  const [apiStatus, setApiStatus] = useState('checking')
  const [settings, setSettings] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [pendingMock, setPendingMock] = useState(null)
  useEffect(() => {
    let active = true
    setApiStatus('checking')
    health()
      .then((data) => {
        if (!active) return
        if (data.mockMode) setApiStatus('mock')
        else setApiStatus(data.analysisAvailable ? 'live' : 'unavailable')
      })
      .catch(() => {
        if (active) setApiStatus('offline')
      })
    return () => {
      active = false
    }
  }, [attempt])
  const title = modules[state.activeModule].label
  const modeLabel = {
    checking: 'Checking API',
    offline: 'API offline',
    mock: 'Mock mode',
    live: 'Live mode',
    unavailable: 'Live AI unavailable',
  }[apiStatus]
  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace">
        Skip to workspace
      </a>
      <aside className="sidebar no-print">
        <div className="brand">
          <span className="brand-mark">D</span>
          <div>
            <strong>DevPulse</strong>
            <small>Studio</small>
          </div>
        </div>
        <p className="nav-label">Developer workspace</p>
        <nav aria-label="Modules">
          {Object.entries(modules).map(([key, module]) => (
            <button
              key={key}
              className={`nav-item ${state.activeModule === key ? 'active' : ''}`}
              aria-current={state.activeModule === key ? 'page' : undefined}
              aria-label={module.label}
              onClick={() => dispatch({ type: 'NAVIGATE', module: key })}
            >
              <span className="nav-icon" aria-hidden="true">
                {module.icon}
              </span>
              <span className="nav-text">{module.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button aria-label="Open provider settings" onClick={() => setSettings(true)}>
            Settings
          </button>
          <p>
            <span className={`status-dot ${apiStatus}`} />
            {modeLabel}
          </p>
        </div>
      </aside>
      <main id="workspace" className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">Developer workspace</p>
            <h1>{title}</h1>
          </div>
          <div className="mode-badge" role="status">
            <span className={`status-dot ${apiStatus}`} />
            {modeLabel}
          </div>
        </header>
        {apiStatus === 'offline' && (
          <div className="notice no-print">
            The API is unavailable. Your inputs are preserved.{' '}
            <button onClick={() => setAttempt((value) => value + 1)}>Retry connection</button>
          </div>
        )}
        <div hidden={state.activeModule !== 'api-compare'}>
          <Compatibility
            onMock={(config) => {
              setPendingMock(config)
              dispatch({ type: 'NAVIGATE', module: 'api-mocker' })
            }}
          />
        </div>
        <div hidden={state.activeModule !== 'api-mocker'}>
          <ApiMocker pendingMock={pendingMock} dismissMock={() => setPendingMock(null)} />
        </div>
        <div hidden={state.activeModule !== 'change-impact'}>
          <ChangeImpact />
        </div>
        {!['api-mocker', 'api-compare', 'change-impact'].includes(state.activeModule) && (
          <AnalysisPanel key={state.activeModule} module={state.activeModule} />
        )}
        <footer className="page-footer no-print">
          DevPulse Studio · tools for code, incidents, documentation, careers and APIs
        </footer>
      </main>
      {settings && <SettingsModal onClose={() => setSettings(false)} />}
    </div>
  )
}
export default function App() {
  return (
    <WorkspaceProvider>
      <Dashboard />
    </WorkspaceProvider>
  )
}
