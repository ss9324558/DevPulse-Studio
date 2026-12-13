import { useEffect, useMemo, useState } from 'react'
import { analyze, health } from './api.js'

const MODULES = {
  'code-auditor': {
    label: 'Code Auditor',
    description: 'Spot security risks and logic hazards before they reach a pull request.',
    sample: 'function getUser(req) { return db.users.find({ id: req.query.id }) }',
    placeholder: 'Paste a function, diff, or review excerpt…',
  },
  'log-analyzer': {
    label: 'Log Analyzer',
    description: 'Turn a stack trace into a likely cause and a safe debugging sequence.',
    sample: 'Error: connect ETIMEDOUT api.internal\n    at fetchData (src/client.js:42:11)',
    placeholder: 'Paste a stack trace or incident log…',
  },
}

function Result({ result }) {
  if (!result) return <div className="empty-result">Your structured findings will appear here.</div>
  return <div className="result-content">
    <div className="score-row"><span>Confidence score</span><strong>{result.score}/100</strong></div>
    <p className="summary">{result.summary}</p>
    {result.sections.map((section) => <article className={`finding ${section.severity}`} key={section.title}>
      <div className="finding-heading"><h3>{section.title}</h3><span>{section.severity}</span></div>
      <p>{section.content}</p>
    </article>)}
  </div>
}

export default function App() {
  const [activeModule, setActiveModule] = useState('code-auditor')
  const [input, setInput] = useState('')
  const [result, setResult] = useState(null)
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [apiStatus, setApiStatus] = useState('checking')
  const module = useMemo(() => MODULES[activeModule], [activeModule])

  useEffect(() => {
    setInput('')
    setResult(null)
    setError('')
  }, [activeModule])

  useEffect(() => {
    health().then((data) => setApiStatus(data.mockMode ? 'mock' : 'live')).catch(() => setApiStatus('offline'))
  }, [])

  function loadSample() {
    setInput(module.sample)
    setError('')
  }

  async function submit(event) {
    event.preventDefault()
    setStatus('loading')
    setError('')
    try {
      setResult(await analyze({ module: activeModule, primaryInput: input }))
      setStatus('success')
    } catch (requestError) {
      setResult(null)
      setError(requestError.message)
      setStatus('error')
    }
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">D</span><div><strong>DevPulse</strong><small>Studio</small></div></div>
      <p className="nav-label">Developer workspace</p>
      {Object.entries(MODULES).map(([key, item]) => <button className={`nav-item ${activeModule === key ? 'active' : ''}`} key={key} onClick={() => setActiveModule(key)}>
        <span className="nav-icon">{key === 'code-auditor' ? '</>' : '⌁'}</span>{item.label}
      </button>)}
      <div className="sidebar-footer"><span className={`status-dot ${apiStatus}`} /> API {apiStatus === 'mock' ? 'mock mode' : apiStatus}</div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div><p className="eyebrow">Developer operations / Phase 1</p><h1>{module.label}</h1></div><div className="mode-badge"><span className="status-dot mock" /> Mock AI enabled</div></header>
      <section className="intro"><p>{module.description}</p><button className="secondary-button" onClick={loadSample}>Load sample data</button></section>
      <div className="workspace-grid">
        <form className="panel input-panel" onSubmit={submit}>
          <div className="panel-heading"><div><span className="step">01</span><h2>Input</h2></div><span className="char-count">{input.length.toLocaleString()} / 30,000</span></div>
          <textarea value={input} onChange={(event) => setInput(event.target.value)} placeholder={module.placeholder} maxLength={30000} />
          {error && <p className="error-message">{error}</p>}
          <button className="primary-button" disabled={status === 'loading' || !input.trim()}>{status === 'loading' ? 'Analyzing…' : 'Analyze input →'}</button>
        </form>
        <section className="panel result-panel"><div className="panel-heading"><div><span className="step">02</span><h2>Findings</h2></div>{result && <span className="success-label">Complete</span>}</div><Result result={result} /></section>
      </div>
      <footer className="page-footer">Built for developers · deterministic demo mode keeps local work reproducible</footer>
    </main>
  </div>
}
