import { ANALYSIS_CHARACTERS } from '../../../shared/limits.js'
import React, { createContext, useContext, useReducer, useEffect } from 'react'
import { initialWorkspace, workspaceReducer } from './workspace.js'
import { modules } from '../../../shared/samples.js'
function route() {
  const key = location.hash.slice(1)
  return Object.hasOwn(modules, key) ? key : initialWorkspace.activeModule
}
const Context = createContext(null)
export function WorkspaceProvider({ children }) {
  const [state, dispatch] = useReducer(workspaceReducer, initialWorkspace, (base) => ({
    ...base,
    activeModule: route(),
  }))
  useEffect(() => {
    function follow() {
      dispatch({ type: 'NAVIGATE', module: route() })
    }
    window.addEventListener('hashchange', follow)
    window.addEventListener('popstate', follow)
    return () => {
      window.removeEventListener('hashchange', follow)
      window.removeEventListener('popstate', follow)
    }
  }, [])
  useEffect(() => {
    if (route() !== state.activeModule) history.pushState(null, '', '#' + state.activeModule)
  }, [state.activeModule])
  function transferPayload(module, payload, source) {
    if (typeof payload !== 'string' || !payload.trim() || payload.length > ANALYSIS_CHARACTERS)
      throw new Error('Transfer must contain 1–30,000 characters. Select fewer files.')
    dispatch({ type: 'TRANSFER', module, payload, source })
  }
  return (
    <Context.Provider value={{ state, dispatch, transferPayload }}>{children}</Context.Provider>
  )
}
export const useWorkspace = () => useContext(Context)
