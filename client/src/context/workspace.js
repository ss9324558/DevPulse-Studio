export const blankDraft = () => ({
  primaryInput: '',
  secondaryInput: '',
  result: null,
  status: 'idle',
  error: '',
  revision: 0,
  requestId: null,
  source: null,
})
export const initialWorkspace = { activeModule: 'api-compare', drafts: {}, pending: null }
export function workspaceReducer(state, action) {
  const draft = state.drafts[action.module] || blankDraft()
  const update = (patch) => ({
    ...state,
    drafts: { ...state.drafts, [action.module]: { ...draft, ...patch } },
  })
  switch (action.type) {
    case 'NAVIGATE':
      return { ...state, activeModule: action.module }
    case 'EDIT_BULLET':
      if (action.module !== 'resume-matcher' || !draft.result) return state
      return update({
        bulletEdited: true,
        result: {
          ...draft.result,
          sections: draft.result.sections.map((section) =>
            section.title === 'Tailored bullet template'
              ? { ...section, content: action.value }
              : section,
          ),
        },
      })
    case 'EDIT':
      return update({
        [action.field]: action.value,
        revision: draft.revision + 1,
        requestId: null,
        status: 'idle',
        error: '',
        result: null,
      })
    case 'SAMPLE':
      return update({
        primaryInput: action.primary,
        secondaryInput: action.secondary || '',
        revision: draft.revision + 1,
        requestId: null,
        source: null,
        status: 'idle',
        error: '',
        result: null,
      })
    case 'START':
      return update({
        bulletEdited: false,
        requestId: action.id,
        status: 'loading',
        error: '',
        result: null,
      })
    case 'FINISH':
      if (draft.requestId !== action.id || draft.revision !== action.revision) return state
      return update({
        result: action.result,
        error: action.error || '',
        status: action.error ? 'error' : 'success',
        requestId: null,
      })
    case 'CANCEL':
      return draft.requestId === action.id ? update({ requestId: null, status: 'idle' }) : state
    case 'TRANSFER': {
      const transfer = { module: action.module, payload: action.payload, source: action.source }
      if (draft.primaryInput && draft.primaryInput !== action.payload)
        return { ...state, activeModule: action.module, pending: transfer }
      return {
        ...update({
          primaryInput: action.payload,
          secondaryInput: '',
          result: null,
          source: action.source,
          revision: draft.revision + 1,
          requestId: null,
          status: 'idle',
        }),
        activeModule: action.module,
        pending: null,
      }
    }
    case 'APPLY_TRANSFER': {
      if (!state.pending) return state
      const target = state.drafts[state.pending.module] || blankDraft()
      return {
        ...state,
        drafts: {
          ...state.drafts,
          [state.pending.module]: {
            ...target,
            primaryInput: state.pending.payload,
            secondaryInput: '',
            result: null,
            error: '',
            source: state.pending.source,
            revision: target.revision + 1,
            requestId: null,
            status: 'idle',
          },
        },
        pending: null,
      }
    }
    case 'DISMISS_TRANSFER':
      return { ...state, pending: null }
    case 'CLEAR':
      return update({ ...blankDraft(), revision: draft.revision + 1 })
    default:
      return state
  }
}
