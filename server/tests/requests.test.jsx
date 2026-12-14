// @vitest-environment jsdom
import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from '../../client/src/App.jsx'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const click = (name) => fireEvent.click(screen.getByRole('button', { name }))

it('times out a stalled analysis, cancels on navigation and allows a fresh retry', async () => {
  const deadline = new AbortController()
  const timeout = vi.spyOn(AbortSignal, 'timeout')
  const stalled = (_, { signal }) =>
    new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ success: true, mockMode: true }))
    .mockImplementationOnce(stalled)
    .mockImplementationOnce(stalled)
    .mockResolvedValueOnce(
      Response.json({
        success: true,
        mocked: true,
        score: 70,
        summary: 'Retry complete',
        sections: [],
      }),
    )
  vi.stubGlobal('fetch', fetch)
  render(<App />)
  await screen.findAllByText('Mock mode')
  click('Code Auditor')
  click('Load sample data')
  timeout.mockReturnValueOnce(deadline.signal)
  click('Analyze input →')
  expect(timeout).toHaveBeenLastCalledWith(20000)
  deadline.abort(new DOMException('Timed out', 'TimeoutError'))
  expect((await screen.findByRole('alert')).textContent).toBe('Timed out')
  click('Analyze input →')
  const signal = fetch.mock.calls[2][1].signal
  click('Log Analyzer')
  expect(signal.aborted).toBe(true)
  click('Code Auditor')
  click('Analyze input →')
  await screen.findByText('Retry complete')
  expect(screen.queryByRole('alert')).toBeNull()
})
