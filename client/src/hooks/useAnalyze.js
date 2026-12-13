import { useEffect, useRef } from 'react'
import { analyze } from '../api.js'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
export function useAnalyze(module, draft) {
  const { dispatch } = useWorkspace()
  const running = useRef(null)
  function cancel() {
    if (!running.current) return
    running.current.controller.abort()
    dispatch({ type: 'CANCEL', module, id: running.current.id })
    running.current = null
  }
  useEffect(() => cancel, [module])
  async function submit() {
    cancel()
    const id = crypto.randomUUID()
    const controller = new AbortController()
    running.current = { id, controller }
    dispatch({ type: 'START', module, id })
    try {
      const result = await analyze(
        { module, primaryInput: draft.primaryInput, secondaryInput: draft.secondaryInput },
        { signal: controller.signal },
      )
      if (!controller.signal.aborted)
        dispatch({ type: 'FINISH', module, id, revision: draft.revision, result })
    } catch (error) {
      if (!controller.signal.aborted)
        dispatch({ type: 'FINISH', module, id, revision: draft.revision, error: error.message })
    } finally {
      if (running.current?.id === id) running.current = null
    }
  }
  return { submit, cancel }
}
