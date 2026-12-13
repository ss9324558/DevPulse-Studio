import React, { useState } from 'react'
import { MarkdownRenderer } from './MarkdownRenderer.jsx'
import { MermaidBlock } from './MermaidBlock.jsx'
import { downloadMarkdown, resultMarkdown } from '../services/export.js'
export function ResultPanel({ draft, onTransfer }) {
  const [feedback, setFeedback] = useState('')
  const { result, status, error } = draft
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
        <div className="empty-result">Your structured findings will appear here.</div>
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
          {result.sections.map((section, index) => (
            <article className={`finding ${section.severity}`} key={index}>
              <div className="finding-heading">
                <h3>{section.title}</h3>
                <span>{section.severity}</span>
              </div>
              <MarkdownRenderer text={section.content} />
            </article>
          ))}
          {result.diagram && <MermaidBlock source={result.diagram} />}
          <div className="actions no-print">
            <button onClick={copy}>Copy report</button>
            <button onClick={() => downloadMarkdown(result)}>Download Markdown</button>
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
