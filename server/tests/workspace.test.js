import { describe, expect, it } from 'vitest'
import { initialWorkspace, workspaceReducer as reduce } from '../../client/src/context/workspace.js'
import { resultMarkdown } from '../../client/src/services/export.js'

describe('workspace handoffs and exports', () => {
  it('applies a transfer to an empty draft and preserves provenance', () => {
    const state = reduce(initialWorkspace, {
      type: 'TRANSFER',
      module: 'code-auditor',
      payload: 'patch',
      source: 'Log Analyzer',
    })
    expect(state.activeModule).toBe('code-auditor')
    expect(state.drafts['code-auditor']).toMatchObject({
      primaryInput: 'patch',
      source: 'Log Analyzer',
    })
  })
  it('requires an explicit replacement when the destination has edits', () => {
    let state = reduce(initialWorkspace, {
      type: 'EDIT',
      module: 'code-auditor',
      field: 'primaryInput',
      value: 'my changes',
    })
    state = reduce(state, {
      type: 'TRANSFER',
      module: 'code-auditor',
      payload: 'patch',
      source: 'Logs',
    })
    expect(state.drafts['code-auditor'].primaryInput).toBe('my changes')
    expect(reduce(state, { type: 'DISMISS_TRANSFER' }).pending).toBeNull()
    const replaced = reduce(state, { type: 'APPLY_TRANSFER' })
    expect(replaced.drafts['code-auditor'].primaryInput).toBe('patch')
    expect(replaced.pending).toBeNull()
  })
  it.each(['', 'incoming'])(
    'protects secondary notes when the primary input is "%s"',
    (primary) => {
      const module = 'code-auditor'
      const draft = reduce(initialWorkspace, {
        type: 'SAMPLE',
        module,
        primary,
        secondary: 'keep these notes',
      })
      const waiting = reduce(draft, {
        type: 'TRANSFER',
        module,
        payload: 'incoming',
        source: 'Logs',
      })
      expect(waiting.pending?.module).toBe(module)
      expect(reduce(waiting, { type: 'DISMISS_TRANSFER' }).drafts).toEqual(draft.drafts)
      expect(reduce(waiting, { type: 'APPLY_TRANSFER' }).drafts[module]).toMatchObject({
        primaryInput: 'incoming',
        secondaryInput: '',
        revision: 2,
        source: 'Logs',
      })
    },
  )
  it('keeps a completed report on failed handoff and ignores duplicate completions', () => {
    const module = 'log-analyzer'
    let state = reduce(initialWorkspace, { type: 'START', module, id: 'one' })
    const result = { summary: 'Original report' }
    state = reduce(state, { type: 'FINISH', module, id: 'one', revision: 0, result })
    state = reduce(state, { type: 'TRANSFER_ERROR', module, error: 'Select fewer files' })
    expect(state.drafts[module]).toMatchObject({ result, error: 'Select fewer files' })
    expect(reduce(state, { type: 'FINISH', module, id: null, revision: 0, error: 'late' })).toBe(
      state,
    )
  })
  it('clears stale errors when a transfer is applied without a prompt', () => {
    const module = 'code-auditor'
    let state = reduce(initialWorkspace, { type: 'START', module, id: 'one' })
    state = reduce(state, { type: 'FINISH', module, id: 'one', revision: 0, error: 'failed' })
    state = reduce(state, { type: 'TRANSFER', module, payload: 'text', source: 'Logs' })
    expect(state.drafts[module]).toMatchObject({ error: '', status: 'idle', requestId: null })
  })
  it('ignores stale results after input changes or a newer request', () => {
    let state = reduce(initialWorkspace, { type: 'START', module: 'code-auditor', id: 'first' })
    state = reduce(state, {
      type: 'EDIT',
      module: 'code-auditor',
      field: 'primaryInput',
      value: 'new',
    })
    expect(
      reduce(state, {
        type: 'FINISH',
        module: 'code-auditor',
        id: 'first',
        revision: 0,
        result: {},
      }),
    ).toEqual(state)
    state = reduce(state, { type: 'START', module: 'code-auditor', id: 'second' })
    expect(
      reduce(state, {
        type: 'FINISH',
        module: 'code-auditor',
        id: 'first',
        revision: 1,
        result: {},
      }),
    ).toEqual(state)
    state = reduce(state, { type: 'CLEAR', module: 'code-auditor' })
    expect(state.drafts['code-auditor'].primaryInput).toBe('')
  })
  it('exports the complete analysis with a stable supplied timestamp', () => {
    const result = {
      module: 'readme-gen',
      mocked: true,
      score: 70,
      summary: 'Example',
      sections: [{ title: 'Overview', severity: 'info', content: 'Project details' }],
      diagram: 'flowchart LR',
    }
    const output = resultMarkdown(result, '2026-12-13T00:00:00Z')
    expect(output).toContain('2026-12-13T00:00:00Z')
    expect(output).toContain('Project details')
    expect(output).toContain('```mermaid')
    expect(output).not.toContain('undefined')
  })
})
