import React, { useEffect, useState } from 'react'
import { modules } from '../../shared/samples.js'
import { health } from './api.js'
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext.jsx'
import { AnalysisPanel } from './modules/AnalysisPanel.jsx'
import { ApiMocker } from './modules/ApiMocker.jsx'
import { Compatibility } from './modules/Compatibility.jsx'
import { ChangeImpact } from './modules/ChangeImpact.jsx'
import { SettingsModal } from './components/SettingsModal.jsx'

import { Dialog, Icon } from './components/Controls.jsx'
import { Commands, groups, Navigation } from './components/Navigation.jsx'

const compactQuery = '(max-width:1199px)'
function compactPreference() {
  if (window.matchMedia?.(compactQuery).matches) return true
  try {
    return window.localStorage.getItem('devpulse.compact') === 'true'
  } catch {
    return false
  }
}

function Dashboard() {
  const { state, dispatch } = useWorkspace()
  const [apiStatus, setApiStatus] = useState('checking')
  const [dialog, setDialog] = useState(null)
  const [compact, setCompact] = useState(compactPreference)
  const active = state.activeModule
  const lastTool = React.useRef(active)
  function select(key) {
    if (key && Object.hasOwn(modules, key)) {
      setDialog(null)
      dispatch({ type: 'NAVIGATE', module: key })
    } else setDialog(key)
  }
  useEffect(() => {
    const media = window.matchMedia?.(compactQuery)
    const resize = () => setCompact(compactPreference())
    media?.addEventListener('change', resize)
    return () => media?.removeEventListener('change', resize)
  }, [])
  useEffect(() => {
    const shortcut = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!dialog || dialog === 'commands') setDialog(dialog ? null : 'commands')
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [dialog])
  useEffect(() => {
    setDialog(null)
    document.title = modules[active].label + ' · DevPulse Studio'
    if (lastTool.current !== active) {
      lastTool.current = active
      document.getElementById('workspace').focus()
    }
  }, [active])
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
  const local = ['api-compare', 'change-impact'].includes(active)
  const status = local
    ? 'Local processing'
    : apiStatus === 'offline' || apiStatus === 'checking'
      ? modeLabel
      : active === 'api-mocker'
        ? 'Server connected'
        : apiStatus === 'mock'
          ? 'Demo analysis'
          : modeLabel
  const navigation = {
    active,
    select,
    mode: modeLabel,
    compact,
    toggle: () => {
      setCompact(!compact)
      if (!window.matchMedia?.(compactQuery).matches) {
        try {
          window.localStorage.setItem('devpulse.compact', String(!compact))
        } catch {
          /* Continue with the in-memory preference. */
        }
      }
    },
  }
  return (
    <div className={compact ? 'app-shell compact' : 'app-shell'}>
      <a
        className="skip-link"
        href="#workspace"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('workspace').focus()
        }}
      >
        Skip to workspace
      </a>
      <aside className="sidebar no-print">
        <Navigation {...navigation} />
      </aside>
      <main id="workspace" tabIndex={-1} className="main-content">
        <header className="topbar">
          <button
            className="menu-trigger"
            aria-label="Open navigation"
            onClick={() => select('drawer')}
          >
            <Icon name="menu" />
          </button>
          <div>
            <p className="eyebrow">
              {Object.keys(groups).find((name) => groups[name].includes(active))}
            </p>
            <h1>{title}</h1>
          </div>
          <div className="actions no-print">
            <div className="mode-badge" role="status">
              <i className={'dot ' + (local ? 'local' : apiStatus)} />
              {status}
            </div>
            <button
              className="search-button"
              aria-label="Search tools"
              onClick={() => select('commands')}
            >
              <Icon name="search" />
              <kbd>Ctrl / ⌘ K</kbd>
            </button>
          </div>
        </header>
        {apiStatus === 'offline' && (
          <div className="notice no-print">
            The API is unavailable.{' '}
            {local ? 'Local tools still work.' : 'Your inputs are preserved.'}{' '}
            <button onClick={() => setAttempt((value) => value + 1)}>Retry connection</button>
          </div>
        )}
        <div hidden={state.activeModule !== 'api-compare'}>
          <Compatibility
            onMock={(config, proposed) => {
              setPendingMock({ config, proposed })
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
      </main>
      {dialog === 'drawer' && (
        <Dialog title="Navigation" drawer onClose={() => select(null)}>
          <Navigation {...navigation} drawer />
        </Dialog>
      )}
      {['commands', 'help'].includes(dialog) && (
        <Commands select={select} help={dialog === 'help'} />
      )}
      {dialog === 'settings' && <SettingsModal onClose={() => select(null)} />}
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
