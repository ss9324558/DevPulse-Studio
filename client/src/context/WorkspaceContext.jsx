import React, { createContext, useContext, useReducer } from 'react'
import { initialWorkspace, workspaceReducer } from './workspace.js'
const Context = createContext(null)
export function WorkspaceProvider({ children }) {
  const [state, dispatch] = useReducer(workspaceReducer, initialWorkspace)
  function transferPayload(module, payload, source) {
    if (typeof payload !== 'string' || !payload.trim() || payload.length > 30000)
      throw new Error('Transfer must contain 1–30,000 characters. Select fewer files.')
    dispatch({ type: 'TRANSFER', module, payload, source })
  }
  return (
    <Context.Provider value={{ state, dispatch, transferPayload }}>{children}</Context.Provider>
  )
}
export const useWorkspace = () => useContext(Context)
