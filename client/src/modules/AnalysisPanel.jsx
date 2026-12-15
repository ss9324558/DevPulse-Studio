import React from 'react'
import { modules } from '../../../shared/samples.js'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { blankDraft } from '../context/workspace.js'
import { useAnalyze } from '../hooks/useAnalyze.js'
import { InputPanel } from '../components/InputPanel.jsx'
import { ResultPanel } from '../components/ResultPanel.jsx'
import { RepoPanel } from './RepoPanel.jsx'
import { LogGroups } from './LogGroups.jsx'
export function AnalysisPanel({ module }) {
  const { state, dispatch, transferPayload } = useWorkspace()
  const definition = modules[module]
  const draft = state.drafts[module] || blankDraft()
  const { submit, cancel } = useAnalyze(module, draft)
  function edit(field, value) {
    if (draft.bulletEdited && draft.result && !canReplace()) return
    cancel()
    dispatch({ type: 'EDIT', module, field, value })
  }
  function canReplace() {
    if (draft.bulletEdited && draft.result)
      return window.confirm('Discard the edited bullet and report?')
    if (!draft.primaryInput && !draft.secondaryInput) return true
    if (
      draft.primaryInput === definition.sample &&
      draft.secondaryInput === (definition.secondarySample || '')
    )
      return true
    return window.confirm('Discard the current input and report?')
  }
  function sample(primary = definition.sample, secondary = definition.secondarySample) {
    if (!canReplace()) return
    cancel()
    dispatch({ type: 'SAMPLE', module, primary, secondary })
  }
  function transfer(action) {
    try {
      transferPayload(action.targetModule, action.payload, definition.label)
    } catch (error) {
      dispatch({
        type: 'FINISH',
        module,
        id: draft.requestId,
        revision: draft.revision,
        error: error.message,
      })
    }
  }
  return (
    <>
      <section className="intro no-print">
        <p>{definition.description}</p>
        <div className="actions">
          <button className="secondary-button" onClick={() => sample()}>
            Load sample data
          </button>
          {definition.safeSample && (
            <button onClick={() => sample(definition.safeSample, '')}>Load safe sample</button>
          )}
          <button
            onClick={() => {
              if (!canReplace()) return
              cancel()
              dispatch({ type: 'CLEAR', module })
            }}
          >
            Clear
          </button>
        </div>
      </section>
      {draft.source && <p className="notice">Input received from {draft.source}.</p>}
      {state.pending?.module === module && (
        <div className="notice" role="status">
          A transfer from {state.pending.source} is ready. Your current editor has been preserved.
          <div className="actions">
            <button
              onClick={() => {
                cancel()
                dispatch({ type: 'APPLY_TRANSFER' })
              }}
            >
              Replace with transferred input
            </button>
            <button onClick={() => dispatch({ type: 'DISMISS_TRANSFER' })}>
              Keep current input
            </button>
          </div>
        </div>
      )}
      {module === 'log-analyzer' && (
        <LogGroups onSelect={(value) => canReplace() && edit('primaryInput', value)} />
      )}
      {module === 'readme-gen' && (
        <RepoPanel
          metadata={draft.secondaryInput}
          revision={draft.revision}
          onLoad={sample}
          onTransfer={(payload) => transferPayload('code-auditor', payload, 'README Generator')}
        />
      )}
      <div className="workspace-grid">
        <form
          className="panel input-panel no-print"
          onSubmit={(event) => {
            event.preventDefault()
            if (!draft.bulletEdited || !draft.result || canReplace()) submit()
          }}
        >
          <div className="panel-heading">
            <div>
              <span className="step">01</span>
              <h2>Input</h2>
            </div>
          </div>
          <InputPanel
            label={definition.primaryLabel}
            value={draft.primaryInput}
            onChange={(value) => edit('primaryInput', value)}
            placeholder={definition.placeholder}
            required
          />
          <InputPanel
            label={
              definition.secondaryLabel ||
              (module === 'readme-gen' ? 'Repository metadata' : 'Additional context')
            }
            value={draft.secondaryInput}
            onChange={(value) => edit('secondaryInput', value)}
            required={module === 'resume-matcher'}
          />
          <button
            className="primary-button"
            disabled={
              draft.status === 'loading' ||
              !draft.primaryInput.trim() ||
              (module === 'resume-matcher' && !draft.secondaryInput.trim())
            }
          >
            {draft.status === 'loading' ? 'Analyzing…' : 'Analyze input →'}
          </button>
        </form>
        <ResultPanel
          key={draft.requestId || draft.revision}
          onBullet={(value) => dispatch({ type: 'EDIT_BULLET', module, value })}
          draft={draft}
          onTransfer={transfer}
        />
      </div>
    </>
  )
}
