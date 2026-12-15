import React, { useEffect, useRef, useState } from 'react'
import { downloadFile } from '../services/export.js'
const icons = {
  'api-compare': 'M4 7h16l-4-4M20 17H4l4 4M20 7l-4 4M4 17l4-4',
  'api-mocker':
    'M9 3H7a2 2 0 0 0-2 2v5l-2 2 2 2v5a2 2 0 0 0 2 2h2M15 3h2a2 2 0 0 1 2 2v5l2 2-2 2v5a2 2 0 0 1-2 2h-2M10 12h4',
  'change-impact': 'M9 3h6v5H9zM12 8v4M5 16v-4h14v4M2 16h6v5H2zM16 16h6v5h-6z',
  'code-auditor': 'M12 2l9 4v6q0 6-9 10-9-4-9-10V6zM8 12l3 3 5-6',
  'log-analyzer': 'M2 12h5l3-9 4 18 3-9h5',
  'readme-gen': 'M5 2h10l4 4v16H5zM14 2v6h5M9 12h6M9 16h5',
  'resume-matcher': 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 21q1-7 9-6M14 18l3 3 5-6',
  settings:
    'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1M12 17v.2',
  collapse: 'M3 4h18v16H3zM9 4v16',
  menu: 'M3 5h18M3 12h18M3 19h18',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  copy: 'M8 8h12v13H8zM15 5V3H4v13h1',
  import: 'M12 16V3m-5 5 5-5 5 5M3 15v6h18v-6',
  play: 'M6 4l13 8-13 8z',
}
export function Icon({ name }) {
  return (
    <svg
      width="20"
      height="20"
      aria-hidden="true"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.75"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  )
}

export function Dialog({ title, onClose, children, drawer = false }) {
  const ref = useRef(null)
  useEffect(() => {
    const trigger = document.activeElement
    const panel = ref.current
    panel.querySelector('input,select,button')?.focus()
    return () => trigger?.focus()
  }, [])
  function keyboard(e) {
    if (e.key === 'Escape') onClose()
    if (e.key !== 'Tab') return
    const items = [...ref.current.querySelectorAll('button:enabled,input:enabled,select:enabled')]
    const first = items[0],
      last = items.at(-1)
    if (document.activeElement === (e.shiftKey ? first : last)) {
      e.preventDefault()
      const next = e.shiftKey ? last : first
      next.focus()
    }
  }
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={ref}
        onKeyDown={keyboard}
        className={drawer ? 'drawer' : 'panel dialog'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        {children}
      </div>
    </div>
  )
}
export function CopyButton({ text, label }) {
  const [feedback, setFeedback] = useState('')
  useEffect(() => setFeedback(''), [text])
  return (
    <>
      <button
        type="button"
        title={label}
        aria-label={label}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            setFeedback('Copied')
          } catch {
            setFeedback('Clipboard unavailable. Select and copy manually.')
          }
        }}
      >
        <Icon name="copy" />
      </button>
      <span role="status">{feedback}</span>
    </>
  )
}
export function Download({ filename, type, content, children, primary }) {
  const [feedback, setFeedback] = useState('')
  return (
    <>
      <button
        type="button"
        className={primary ? 'primary-button' : ''}
        onClick={() => {
          try {
            downloadFile(filename, content(), type)
            setFeedback('Download requested for ' + filename)
          } catch {
            setFeedback('Unable to prepare download.')
          }
        }}
      >
        {children}
      </button>
      <span role="status">{feedback}</span>
    </>
  )
}
