// @vitest-environment jsdom
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '../../client/src/App.jsx'
import { MermaidBlock } from '../../client/src/components/MermaidBlock.jsx'
import { health, analyze, api } from '../../client/src/api.js'
vi.mock('../../client/src/api.js', () => ({
  API_BASE: 'http://localhost:5000',
  api: vi.fn(),
  health: vi.fn(),
  analyze: vi.fn(),
}))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
  sessionStorage.clear()
})
const click = (name) => fireEvent.click(screen.getByRole('button', { name, exact: true }))
const result = {
  success: true,
  mocked: true,
  module: 'code-auditor',
  summary: 'Review complete',
  score: 70,
  sections: [{ title: 'Security', severity: 'info', content: 'Review your boundaries' }],
}

describe('developer workspace UI', () => {
  it('groups a local file and only transfers the selected error to the log editor', async () => {
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    click('Log Analyzer')
    fireEvent.click(screen.getByText('Group repeated errors in a local log file'))
    const text = 'Error: listen EPERM requestId=one\nError: listen EPERM requestId=two'
    const input = screen.getByLabelText('Text log up to 1 MiB')
    fireEvent.change(input, { target: { files: [{ size: text.length, text: async () => text }] } })
    await screen.findByText(/2 error lines/)
    click('Replace input with line 1')
    expect(screen.getByLabelText('Log or stack trace *').value).toBe(text.split('\n')[0])
    expect(analyze).not.toHaveBeenCalled()
    expect(api).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { files: [{ size: 1024 * 1024 + 1 }] } })
    expect(screen.getByRole('alert').textContent).toContain('1 MiB')
  })
  it('combines pull request pages, clears stale data on edits and supports an offline example', async () => {
    health.mockResolvedValue({ mockMode: true })
    const pull = { repository: 'example/project', number: 1 }
    api
      .mockResolvedValueOnce({
        ...pull,
        files: [{ path: 'api.js', status: 'modified' }],
        nextPage: 2,
      })
      .mockResolvedValueOnce({
        ...pull,
        files: [{ path: 'orders.js', status: 'modified' }],
        nextPage: null,
      })
    render(<App />)
    click('Change Impact')
    click('Load sample data')
    click('Load sample changes')
    expect(screen.getByText('Outside the map (1)')).toBeTruthy()
    expect(api).not.toHaveBeenCalled()
    const input = screen.getByLabelText('Public GitHub pull request')
    fireEvent.change(input, { target: { value: 'https://github.com/example/project/pull/1' } })
    click('Fetch changed files')
    await screen.findByText(/Open an import map for this repository/)
    const graph = {
      nodes: ['api.js', 'orders.js', 'profile.js', 'app.js', 'main.js'],
      edges: [
        ['orders.js', 'api.js'],
        ['profile.js', 'api.js'],
        ['app.js', 'orders.js'],
        ['main.js', 'app.js'],
      ].map(([from, to]) => ({ from, to })),
    }
    fireEvent.change(screen.getByLabelText('Local import map'), {
      target: { files: [{ size: 500, text: async () => JSON.stringify(graph) }] },
    })
    await screen.findByText('Other affected files (4)')
    click('Load more files')
    await screen.findByText('Other affected files (3)')
    expect(api.mock.calls[1][0]).toContain('page=2')
    fireEvent.change(input, { target: { value: '' } })
    expect(screen.queryByText('Other affected files (3)')).toBeNull()
  })
  it('compares locally, invalidates edited results and transfers a masked baseline on confirmation', async () => {
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    click('Load sample data')
    click('Compare responses')
    expect(screen.getByText('$.user.id')).toBeTruthy()
    expect(screen.getByText('$.orders[*].currency')).toBeTruthy()
    click('Mock previous response')
    const config = screen.getByLabelText('JSON configuration *')
    expect(JSON.parse(config.value).schema).toBeTruthy()
    click('Use response shape')
    expect(JSON.parse(config.value).example.user).toEqual({
      id: 1,
      name: 'sample',
      email: 'sample',
    })
    expect(api).not.toHaveBeenCalled()
    click('API Compatibility')
    fireEvent.change(screen.getByLabelText('Proposed response'), { target: { value: '[' } })
    expect(screen.queryByText('$.user.id')).toBeNull()
    click('Compare responses')
    expect(screen.getByRole('alert').textContent).toContain('Proposed response')
    click('Clear')
    expect(screen.getByLabelText('Previous response').value).toBe('')
    await screen.findAllByText('Mock mode')
  })
  it('explores a dependency graph by selecting an importer', async () => {
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    click('Change Impact')
    click('Load sample data')
    expect(screen.getByText(/Potentially affected files · 4 of 5/)).toBeTruthy()
    click('dashboard.jsx')
    expect(screen.getByLabelText('Changed file').value).toBe('dashboard.jsx')
    expect(screen.getByText(/Potentially affected files · 1 of 5/)).toBeTruthy()
    await screen.findAllByText('Mock mode')
  })
  it('shows real health state and preserves drafts across navigation', async () => {
    health.mockResolvedValue({ mockMode: false, analysisAvailable: true })
    render(<App />)
    click('Code Auditor')
    await screen.findAllByText('Live mode')
    fireEvent.change(screen.getByLabelText('Code or diff *'), { target: { value: 'my draft' } })
    click('Log Analyzer')
    click('Code Auditor')
    expect(screen.getByLabelText('Code or diff *').value).toBe('my draft')
  })
  it('distinguishes unavailable analysis from an offline server', async () => {
    health.mockResolvedValue({ mockMode: false, analysisAvailable: false })
    render(<App />)
    await screen.findAllByText('Live AI unavailable')
    click('API Mocker')
    expect(screen.getByRole('button', { name: 'Register endpoint' }).disabled).toBe(false)
  })
  it('reports offline state and retries health', async () => {
    health.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ mockMode: true })
    render(<App />)
    await screen.findByText(/The API is unavailable/)
    click('Retry connection')
    await screen.findAllByText('Mock mode')
  })
  it('handles an analysis and blocks stale completion after editing', async () => {
    health.mockResolvedValue({ mockMode: true })
    let finish
    analyze.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    render(<App />)
    click('Code Auditor')
    click('Load sample data')
    click('Analyze input →')
    await screen.findByText('Analyzing input…')
    fireEvent.change(screen.getByLabelText('Code or diff *'), { target: { value: 'newer draft' } })
    finish(result)
    await waitFor(() => expect(screen.queryByText('Review complete')).toBeNull())
    analyze.mockResolvedValue(result)
    click('Analyze input →')
    await screen.findByText('Review complete')
  })
  it('transfers a proposed fix and preserves existing target edits', async () => {
    health.mockResolvedValue({ mockMode: true })
    analyze.mockResolvedValue({
      ...result,
      module: 'log-analyzer',
      suggestedAction: {
        label: 'Verify fix security',
        targetModule: 'code-auditor',
        payload: 'proposed patch',
      },
    })
    render(<App />)
    click('Code Auditor')
    fireEvent.change(screen.getByLabelText('Code or diff *'), {
      target: { value: 'existing code' },
    })
    click('Log Analyzer')
    click('Load sample data')
    click('Analyze input →')
    await screen.findByText('Review complete')
    click('Verify fix security')
    expect(screen.getByLabelText('Code or diff *').value).toBe('existing code')
    click('Replace with transferred input')
    expect(screen.getByLabelText('Code or diff *').value).toBe('proposed patch')
  })
  it('stores BYOK only in session storage and masks the field', () => {
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    click('Open provider settings')
    const input = screen.getByLabelText('Session API key')
    expect(input.type).toBe('password')
    fireEvent.change(input, { target: { value: 'demo-session-value' } })
    click('Save session')
    expect(sessionStorage.getItem('devpulse.key')).toBe('demo-session-value')
    expect(localStorage.getItem('devpulse.key')).toBeNull()
  })
  it('keeps the README draft editable through unexpected metadata and recovery', async () => {
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    click('README Generator')
    click('Load sample data')
    const editor = screen.getByLabelText('Repository metadata')
    const original = editor.value
    const edit = (value) => fireEvent.change(editor, { target: { value } })
    for (const value of [
      'free text',
      '{',
      '{"tree":[]}',
      '{"tree":{}}',
      '{"tree":[null]}',
      '{"tree":[{"type":"blob","path":{}}]}',
      '{"tree":[{"type":"blob","path":"../invalid"}]}',
      '{"tree":[],"name":{},"language":{},"stars":{}}',
    ]) {
      edit(value)
      expect(screen.getByLabelText('Repository metadata').value).toBe(value)
      expect(screen.queryByRole('checkbox')).toBeNull()
    }
    edit(original)
    fireEvent.click(screen.getByLabelText('client/src/App.jsx'))
    expect(screen.getByLabelText('client/src/App.jsx').checked).toBe(true)
    await screen.findAllByText('Mock mode')
  })
  it('hands selected sample repository files to the auditor without network access', async () => {
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    click('README Generator')
    click('Load sample data')
    fireEvent.click(screen.getByLabelText('client/src/App.jsx'))
    click('Audit selected files')
    await waitFor(() =>
      expect(screen.getByLabelText('Code or diff *').value).toContain(
        'export default function App',
      ),
    )
    expect(api).not.toHaveBeenCalled()
  })
  it('requires both resume inputs and displays a request error', async () => {
    health.mockResolvedValue({ mockMode: true })
    analyze.mockRejectedValue(new Error('Rate limit reached'))
    render(<App />)
    click('Resume Matcher')
    expect(screen.getByRole('button', { name: 'Analyze input →' }).disabled).toBe(true)
    click('Load sample data')
    click('Analyze input →')
    await screen.findByRole('alert')
    expect(screen.getByRole('alert').textContent).toContain('Rate limit reached')
  })
  it('registers a mock endpoint and preserves it across navigation', async () => {
    health.mockResolvedValue({ mockMode: true })
    api.mockResolvedValue({
      success: true,
      endpointId: 'demo-id',
      url: '/api/mock/live/demo-id',
      expiresAt: new Date(Date.now() + 1000).toISOString(),
    })
    render(<App />)
    click('API Mocker')
    click('Register endpoint')
    await screen.findByText('http://localhost:5000/api/mock/live/demo-id')
    click('Code Auditor')
    click('API Mocker')
    expect(screen.getByText('http://localhost:5000/api/mock/live/demo-id')).toBeTruthy()
    click('Delete endpoint')
    await waitFor(() =>
      expect(screen.queryByText('http://localhost:5000/api/mock/live/demo-id')).toBeNull(),
    )
  })
  it('invalidates both completed and pending contract results on edits', async () => {
    health.mockResolvedValue({ mockMode: true })
    const pending = Promise.withResolvers()
    const verdict = { valid: true, mismatches: [], latencyMs: 1 }
    api
      .mockResolvedValueOnce({ endpointId: 'demo', url: '/demo', expiresAt: Date.now() })
      .mockResolvedValueOnce(verdict)
      .mockReturnValueOnce(pending.promise)
    render(<App />)
    click('API Mocker')
    click('Register endpoint')
    const sample = await screen.findByLabelText('Sample response JSON')
    const edit = (value) => fireEvent.change(sample, { target: { value } })
    edit('[{}]')
    click('Validate contract')
    await screen.findByText(/Contract passed/)
    edit('[]')
    expect(screen.queryByText(/Contract passed/)).toBeNull()
    click('Validate contract')
    edit('[{}]')
    pending.resolve(verdict)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Validate contract' }).disabled).toBe(false),
    )
    expect(screen.queryByText(/Contract passed/)).toBeNull()
  })
  it('copies a complete report and invokes browser printing', async () => {
    health.mockResolvedValue({ mockMode: true })
    analyze.mockResolvedValue(result)
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    render(<App />)
    click('Code Auditor')
    click('Load sample data')
    click('Analyze input →')
    await screen.findByText('Review complete')
    click('Copy report')
    await screen.findByText('Copied')
    expect(writeText.mock.calls[0][0]).toContain('Review your boundaries')
    click('Print / PDF')
    expect(print).toHaveBeenCalledTimes(1)
  })
  it('renders generated architecture and isolates invalid diagram source', () => {
    const { rerender } = render(
      <MermaidBlock source={'flowchart LR\nA["Client"]\nB["Server"]\nA --> B'} />,
    )
    expect(screen.getByRole('img', { name: 'Repository architecture preview' })).toBeTruthy()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    rerender(<MermaidBlock source="broken source" />)
    expect(screen.getByText(/This preview supports/)).toBeTruthy()
    log.mockRestore()
  })
})
