export const blankDraft = () => ({
  primaryInput: '',
  secondaryInput: '',
  result: null,
  bulletEdited: false,
  status: 'idle',
  error: '',
  revision: 0,
  requestId: null,
  source: null,
})
export const initialWorkspace = { activeModule: 'api-compare', drafts: {}, pending: null }

// A new input revision invalidates every result and request tied to the old text.
// Start from a fresh draft so stale errors and edited flags cannot cross revisions.
function revisedDraft(draft, inputs = {}) {
  return { ...blankDraft(), revision: draft.revision + 1, ...inputs }
}

function acceptTransfer(state, { module, payload, source }) {
  const draft = state.drafts[module] ?? blankDraft()
  return {
    ...state,
    activeModule: module,
    pending: null,
    drafts: {
      ...state.drafts,
      [module]: revisedDraft(draft, { primaryInput: payload, source }),
    },
  }
}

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
      return update(
        revisedDraft(draft, {
          primaryInput: draft.primaryInput,
          secondaryInput: draft.secondaryInput,
          source: draft.source,
          [action.field]: action.value,
        }),
      )
    case 'SAMPLE':
      return update(
        revisedDraft(draft, {
          primaryInput: action.primary,
          secondaryInput: action.secondary || '',
        }),
      )
    case 'CLEAR':
      return update(revisedDraft(draft))
    case 'TRANSFER_ERROR':
      return update({ error: action.error })
    case 'START':
      return update({
        bulletEdited: false,
        requestId: action.id,
        status: 'loading',
        error: '',
        result: null,
      })
    case 'FINISH':
      // A retry can share a revision, but only its own request ID may finish it.
      if (
        draft.status !== 'loading' ||
        draft.requestId !== action.id ||
        draft.revision !== action.revision
      )
        return state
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
      // A transfer replaces both inputs. Protect notes even if the primary text
      // is empty or is the same as the incoming text.
      if (draft.secondaryInput || (draft.primaryInput && draft.primaryInput !== action.payload))
        return { ...state, activeModule: action.module, pending: transfer }
      return acceptTransfer(state, transfer)
    }
    case 'APPLY_TRANSFER':
      return state.pending ? acceptTransfer(state, state.pending) : state
    case 'DISMISS_TRANSFER':
      return { ...state, pending: null }
    default:
      return state
  }
}
