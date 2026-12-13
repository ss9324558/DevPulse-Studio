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
