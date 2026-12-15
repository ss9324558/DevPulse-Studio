import React, { useState } from 'react'
import { MarkdownRenderer } from './MarkdownRenderer.jsx'
import { MermaidBlock } from './MermaidBlock.jsx'
import { downloadMarkdown, resultMarkdown } from '../services/export.js'
import { Frequency } from '../modules/LogGroups.jsx'
import { groupLogErrors } from '../../../shared/logs.js'

function Finding({ section, audit, onBullet, resume }) {
  const { severity, title, content } = section
  const bullet = resume && title === 'Tailored bullet template'
  const chips =
    resume && ['Matched keywords', 'Missing keywords'].includes(title) && !content.startsWith('No ')
  return (
    <article className={'finding ' + severity}>
      <div className="finding-heading">
        <h3>{title}</h3>
        <span>{severity}</span>
      </div>
      {audit ? (
        <>
          <details className="no-print">
            <summary>{severity === 'info' ? 'Review guidance' : 'How to address this'}</summary>
            <MarkdownRenderer text={content} />
          </details>
          <div className="print-only">
            <MarkdownRenderer text={content} />
          </div>
          <label className="no-print">
            <input type="checkbox" /> Reviewed in context
          </label>
        </>
      ) : bullet ? (
        <>
          <textarea
            className="no-print bullet"
            aria-label="Edit bullet"
            value={content}
            onChange={(event) => onBullet(event.target.value)}
          />
          <p className="print-only">{content}</p>
        </>
      ) : chips ? (
        <div className="actions">
          {content.split(', ').map((skill) => (
            <span className="chip" key={skill}>
              {skill}
            </span>
          ))}
        </div>
      ) : (
        <MarkdownRenderer text={content} />
      )}
    </article>
  )
}

export function ResultPanel({ draft, onTransfer, onBullet }) {
  const [view, setView] = useState('Markdown preview')
  const [severity, setSeverity] = useState('All')
  const [feedback, setFeedback] = useState('')
  const { result, status, error } = draft
  const audit = result?.module === 'code-auditor'
  const resume = result?.module === 'resume-matcher'
  const logs = React.useMemo(
    () => (result?.module === 'log-analyzer' ? groupLogErrors(draft.primaryInput) : null),
    [result, draft.primaryInput],
  )
  async function copy() {
    try {
      await navigator.clipboard.writeText(resultMarkdown(result))
      setFeedback('Copied')
    } catch {
      setFeedback('Clipboard unavailable. Download Markdown instead.')
    }
  }
  return (
    <section className="panel result-panel report" aria-busy={status === 'loading'}>
      <div className="panel-heading">
        <div>
          <span className="step">02</span>
          <h2>Findings</h2>
        </div>
        {result && <span className="success-label">Complete</span>}
      </div>
      {status === 'loading' && <p role="status">Analyzing input…</p>}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {!result && status !== 'loading' && (
        <div className="empty-result">
          Add input or load sample data, then choose Analyze input to view your report.
        </div>
      )}
      {result && (
        <>
          <div className="score-row">
            <span>{result.mocked ? 'Demonstration score' : 'Analysis score'}</span>
            <strong>{result.score}/100</strong>
          </div>
          {result.mocked && (
            <p className="notice">
              Deterministic demo output. Review findings against your code and experience.
            </p>
          )}
          <p className="summary">{result.summary}</p>
          {resume && <progress value={result.score} max="100" aria-label="Keyword overlap" />}
          {logs?.count > 0 && <Frequency groups={logs} />}
          {audit && (
            <>
              <p>
                Pattern checks can miss issues. Verify findings in context and review logic and
                dependencies separately.
              </p>
              <div className="actions no-print">
                {['All', ...new Set(result.sections.map((s) => s.severity))].map((key) => (
                  <button
                    key={key}
                    aria-pressed={key === severity}
                    onClick={() => setSeverity(key)}
                  >
                    {key}
                  </button>
                ))}
              </div>
            </>
          )}
          {result.diagram && (
            <div className="actions no-print">
              {['Markdown preview', 'Diagram'].map((tab) => (
                <button key={tab} aria-pressed={tab === view} onClick={() => setView(tab)}>
                  {tab}
                </button>
              ))}
            </div>
          )}
          <div className={view === 'Diagram' ? 'print-only' : ''}>
            {result.sections.map((section, index) => (
              <div
                className={
                  audit && severity !== 'All' && section.severity !== severity ? 'print-only' : ''
                }
                key={index}
              >
                <Finding
                  section={section}
                  audit={audit}
                  resume={resume}
                  onBullet={(value) => {
                    setFeedback('')
                    onBullet(value)
                  }}
                />
              </div>
            ))}
          </div>
          {result.diagram && (
            <div className={view === 'Diagram' ? '' : 'print-only'}>
              <MermaidBlock source={result.diagram} />
            </div>
          )}
          <div className="actions no-print">
            <button onClick={copy}>Copy report</button>
            <button
              onClick={() => {
                try {
                  downloadMarkdown(result)
                  setFeedback('Markdown download requested')
                } catch {
                  setFeedback('Download unavailable. Copy the report instead.')
                }
              }}
            >
              Download Markdown
            </button>
            <button onClick={() => window.print()}>Print / PDF</button>
            {result.suggestedAction?.payload && (
              <button onClick={() => onTransfer(result.suggestedAction)}>
                {result.suggestedAction.label}
              </button>
            )}
          </div>
          <p role="status">{feedback}</p>
        </>
      )}
    </section>
  )
}
