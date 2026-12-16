// @vitest-environment jsdom
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { analyzeInMockMode } from '../src/services/mockAi.js'
import { modules } from '../../shared/samples.js'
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
  history.replaceState(null, '', '/')
  vi.restoreAllMocks()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
  sessionStorage.clear()
  localStorage.removeItem('devpulse.compact')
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
  it('traces the sample locally, filters matched sites and clears them on revision', async () => {
    health.mockRejectedValue(new Error('offline'))
    render(<App />)
    click('Try sample comparison')
    click('Trace sample fields')
    await screen.findByText('3 changed paths referenced')
    expect(screen.getByText(/^Checkout.tsx:3:/)).toBeTruthy()
    expect(screen.getByText(/^Receipt.ts:2:/)).toBeTruthy()
    click('Referenced only')
    expect(screen.getByText('Showing 3 of 5 listed changes')).toBeTruthy()
    click('All')
    click('Added · 2')
    expect(screen.queryByText(/^Receipt.ts:2:/)).toBeNull()
    click('Show compatible revision')
    expect(screen.queryByText('3 changed paths referenced')).toBeNull()
    expect(api).not.toHaveBeenCalled()
    expect(analyze).not.toHaveBeenCalled()
  })
  it('combines a pasted snippet and selected file and invalidates results on input changes', async () => {
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    click('Try sample comparison')
    fireEvent.click(screen.getByText('Scan your code locally'))
    const root = screen.getByLabelText('Response variable or path')
    fireEvent.change(root, { target: { value: 'result.data' } })
    const input = screen.getByLabelText('JavaScript or TypeScript files')
    fireEvent.change(input, {
      target: {
        files: [{ size: 48, name: 'user.js', text: async () => 'result.data.user.email' }],
      },
    })
    fireEvent.change(screen.getByLabelText('Or paste a snippet'), {
      target: { value: 'result.data.user.name' },
    })
    click('Analyze field impact')
    await screen.findByText('2 changed paths referenced')
    expect(screen.getByText('user.js:1:18')).toBeTruthy()
    expect(screen.getByText('Snippet.tsx:1:18')).toBeTruthy()
    fireEvent.change(root, { target: { value: 'other' } })
    expect(screen.queryByText('user.js:1:18')).toBeNull()
    fireEvent.change(input, { target: { files: [{ name: 'large.ts', size: 262145 }] } })
    click('Analyze field impact')
    expect((await screen.findByRole('alert')).textContent).toContain('256 KiB')
    expect(api).not.toHaveBeenCalled()
  })
  it('ignores a delayed source file after the selection is cleared', async () => {
    health.mockResolvedValue({ mockMode: true })
    const pending = Promise.withResolvers()
    render(<App />)
    click('Try sample comparison')
    fireEvent.click(screen.getByText('Scan your code locally'))
    fireEvent.change(screen.getByLabelText('JavaScript or TypeScript files'), {
      target: { files: [{ name: 'old.js', size: 32, text: () => pending.promise }] },
    })
    click('Analyze field impact')
    click('Clear sources')
    pending.resolve('response.user.name')
    await screen.findAllByText('Mock mode')
    expect(screen.queryByText(/^old.js:/)).toBeNull()
  })

  it('ignores a repository response when the URL changes during a read', async () => {
    health.mockResolvedValue({ mockMode: true })
    const pending = Promise.withResolvers()
    api.mockReturnValueOnce(pending.promise)
    render(<App />)
    click('README Generator')
    const input = screen.getByLabelText('Public GitHub URL')
    fireEvent.change(input, { target: { value: 'https://github.com/demo/first' } })
    click('Fetch repository')
    fireEvent.change(input, { target: { value: 'https://github.com/demo/second' } })
    expect(api.mock.calls[0][1].signal.aborted).toBe(true)
    pending.resolve({ name: 'First', tree: [] })
    await screen.findAllByText('Mock mode')
    expect(screen.getByLabelText('Repository metadata').value).toBe('')
  })
  it('keeps a replacement comparison paired while deleting the previous endpoint', async () => {
    health.mockResolvedValue({ mockMode: true })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const endpoint = { endpointId: 'first', url: '/one', expiresAt: Date.now() + 60000 }
    api
      .mockResolvedValueOnce(endpoint)
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ ...endpoint, endpointId: 'second', url: '/two' })
    render(<App />)
    click('API Mocker')
    click('Register endpoint')
    await screen.findByText('Delete endpoint')
    click('API Compatibility')
    click('Try sample comparison')
    click('Mock previous response')
    click('Use response shape')
    click('Delete endpoint')
    await waitFor(() => expect(screen.queryByText('Delete endpoint')).toBeNull())
    click('Register endpoint')
    await screen.findByText('Use proposed response')
    click('Use proposed response')
    expect(screen.getByLabelText('Sample response JSON').value).toBe(
      modules['api-compare'].secondarySample,
    )
  })
  it('rejects numbers that would silently become null during mock submission', async () => {
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    click('API Mocker')
    fireEvent.change(screen.getByLabelText('JSON configuration *'), {
      target: { value: '{"name":"n","example":{"value":1e400}}' },
    })
    click('Register endpoint')
    expect((await screen.findByRole('alert')).textContent).toContain('finite numbers')
    expect(api).not.toHaveBeenCalled()
  })

  it('stores only the desktop sidebar preference and traps focus in the navigation drawer', async () => {
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    click('Collapse sidebar')
    expect(localStorage.getItem('devpulse.compact')).toBe('true')
    click('Expand sidebar')
    const trigger = screen.getByRole('button', { name: 'Open navigation' })
    trigger.focus()
    fireEvent.click(trigger)
    const drawer = screen.getByRole('dialog', { name: 'Navigation' })
    const first = drawer.querySelector('button')
    expect(document.activeElement).toBe(first)
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })
    expect(document.activeElement.textContent).toBe('Close menu')
    fireEvent.keyDown(drawer, { key: 'Escape' })
    expect(document.activeElement).toBe(trigger)
    await screen.findAllByText('Mock mode')
  })
  it('pages large importer groups while keeping every file reachable', async () => {
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    click('Change Impact')
    const names = Array.from({ length: 60 }, (_, i) => 'importer' + i + '.js')
    const text = JSON.stringify({
      nodes: ['root.js', ...names],
      edges: names.map((from) => ({ from, to: 'root.js' })),
    })
    fireEvent.change(screen.getByLabelText('Local import map'), {
      target: { files: [{ size: text.length, text: async () => text }] },
    })
    await screen.findByText('Direct importers (60)')
    expect(screen.getAllByRole('button', { name: /^Explore / })).toHaveLength(50)
    const picker = screen.getByLabelText('Changed file')
    expect(picker.options).toHaveLength(50)
    click('Next page of files')
    expect(screen.getByLabelText('Changed file').value).toBe('root.js')
    expect(screen.getByLabelText('Changed file').options).toHaveLength(12)
    click('Next page of Direct importers')
    click('importer59.js')
    expect(screen.getByLabelText('Changed file').value).toBe('importer59.js')
  })

  it('runs the offline sample in one action, filters paths and preserves additions in the revision', async () => {
    health.mockRejectedValue(new Error('Offline'))
    render(<App />)
    await screen.findByText(/The API is unavailable/)
    click('Try sample comparison')
    expect(screen.getByText('Potential break · 3')).toBeTruthy()
    click('Added · 2')
    expect(screen.queryByText('$.user.id')).toBeNull()
    fireEvent.change(screen.getByLabelText('Search field paths'), { target: { value: 'currency' } })
    expect(screen.queryByText('$.user.fullName')).toBeNull()
    expect(screen.getByText('$.orders[*].currency')).toBeTruthy()
    click('Show compatible revision')
    expect(screen.getByText('No breaking changes detected')).toBeTruthy()
    expect(screen.getByText('Potential break · 0')).toBeTruthy()
    expect(screen.getByText('Added · 2')).toBeTruthy()
    expect(screen.queryByText('Show compatible revision')).toBeNull()
    expect(api).not.toHaveBeenCalled()
  })
  it('preserves numeric literals during formatting, merges delayed imports and protects edits', async () => {
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    const delayed = Promise.withResolvers()
    const previous = screen.getByLabelText('Previous response')
    const proposed = screen.getByLabelText('Proposed response')
    fireEvent.change(screen.getByLabelText('Previous response file'), {
      target: { files: [{ size: 10, text: () => delayed.promise }] },
    })
    fireEvent.change(proposed, { target: { value: '{"id":2}' } })
    delayed.resolve('{"id":9007199254740993}')
    await waitFor(() => expect(previous.value).toContain('9007199254740993'))
    click('Format previous response')
    expect(previous.value).toContain('  "id": 9007199254740993')
    expect(proposed.value).toBe('{"id":2}')
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    click('Clear')
    expect(proposed.value).toBe('{"id":2}')
    fireEvent.keyDown(proposed, { key: 'Enter', ctrlKey: true })
    expect(screen.getByText('No breaking changes detected')).toBeTruthy()
  })
  it('checks UTF-8 bytes and attributes malformed imports to the correct field', async () => {
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    fireEvent.change(screen.getByLabelText('Previous response file'), {
      target: { files: [{ size: 1048577 }] },
    })
    expect(screen.getByRole('alert').textContent).toContain('Previous response exceeds')
    const proposed = screen.getByLabelText('Proposed response')
    fireEvent.change(proposed, { target: { value: '"é"' } })
    expect(screen.getByText('4 bytes / 1 MiB')).toBeTruthy()
    fireEvent.change(proposed, { target: { value: '[' } })
    click('Format proposed response')
    expect(screen.getByRole('alert').textContent).toMatch(/Proposed response.*line 1/)
    await screen.findAllByText('Mock mode')
  })
  it('supports direct links, keyboard search, dialog focus and history with completed results', async () => {
    history.replaceState(null, '', '/#change-impact')
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    click('Load sample data')
    const trigger = screen.getByRole('button', { name: 'Search tools' })
    trigger.focus()
    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    const search = screen.getByRole('searchbox', { name: 'Search tools' })
    expect(document.activeElement).toBe(search)
    fireEvent.keyDown(search, { key: 'Escape' })
    expect(document.activeElement).toBe(trigger)
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const again = screen.getByRole('searchbox', { name: 'Search tools' })
    fireEvent.change(again, { target: { value: 'compat' } })
    fireEvent.keyDown(again, { key: 'Enter' })
    expect(location.hash).toBe('#api-compare')
    click('Try sample comparison')
    history.back()
    await screen.findByRole('heading', { name: 'Change Impact' })
    expect(screen.getByLabelText('Changed file').value).toBe('api.js')
    history.forward()
    await screen.findByRole('button', { name: 'Show compatible revision' })
  })
  it('pairs proposed data only with the accepted mock and sends it on validation', async () => {
    health.mockResolvedValue({ mockMode: true })
    api
      .mockResolvedValueOnce({
        endpointId: 'paired',
        url: '/paired',
        expiresAt: Date.now() + 60000,
      })
      .mockResolvedValueOnce({
        valid: false,
        mismatches: [{ path: '$.user.name', expected: 'string', actual: 'missing' }],
        latencyMs: 1,
      })
    render(<App />)
    click('Try sample comparison')
    click('Mock previous response')
    click('Use response shape')
    click('Register endpoint')
    await screen.findByText('Use proposed response')
    click('Use proposed response')
    expect(api).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(api.mock.calls[0])).not.toContain('Avery')
    expect(screen.getByLabelText('Sample response JSON').value).toBe(
      modules['api-compare'].secondarySample,
    )
    click('Validate contract')
    await screen.findByText('Expected → Actual')
    expect(api.mock.calls[1][1].body.payload.user).toEqual({ id: '101', fullName: 'Avery' })
  })
  it('rejects oversize proposed validation bodies before sending them', async () => {
    health.mockResolvedValue({ mockMode: true })
    api.mockResolvedValueOnce({
      endpointId: 'paired',
      url: '/paired',
      expiresAt: Date.now() + 60000,
    })
    render(<App />)
    fireEvent.change(screen.getByLabelText('Previous response'), {
      target: { value: '{"field":1}' },
    })
    fireEvent.change(screen.getByLabelText('Proposed response'), {
      target: { value: JSON.stringify({ field: 'é'.repeat(51200) }) },
    })
    click('Compare responses')
    click('Mock previous response')
    click('Use response shape')
    click('Register endpoint')
    await screen.findByText('Use proposed response')
    click('Use proposed response')
    expect(screen.getByRole('alert').textContent).toContain('100 KiB')
    expect(screen.getByLabelText('Sample response JSON').value).toBe('')
    expect(api).toHaveBeenCalledTimes(1)
  })
  it('synchronizes settings with JSON and navigates the bounded map', async () => {
    health.mockResolvedValue({ mockMode: true })
    render(<App />)
    click('API Mocker')
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'PATCH' } })
    fireEvent.change(screen.getByLabelText('Records'), { target: { value: '4' } })
    expect(JSON.parse(screen.getByLabelText('JSON configuration *').value)).toMatchObject({
      method: 'PATCH',
      count: 4,
    })
    click('Change Impact')
    click('Load sample data')
    fireEvent.change(screen.getByLabelText('Search files'), { target: { value: 'profile' } })
    expect(screen.getByText(/1 matching file/)).toBeTruthy()
    click('Zoom in')
    expect(screen.getByText('125%')).toBeTruthy()
    click('Explore profile.js')
    expect(screen.getByLabelText('Changed file').value).toBe('profile.js')
    await screen.findAllByText('Mock mode')
  })
  it('keeps the edited resume bullet in the copied report after navigation', async () => {
    health.mockResolvedValue({ mockMode: true })
    const module = modules['resume-matcher']
    analyze.mockResolvedValue(
      analyzeInMockMode('resume-matcher', module.sample, module.secondarySample),
    )
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    render(<App />)
    click('Resume Matcher')
    click('Load sample data')
    click('Analyze input →')
    fireEvent.change(await screen.findByLabelText('Edit bullet'), {
      target: { value: 'My edited outcome' },
    })
    click('API Compatibility')
    click('Resume Matcher')
    click('Copy report')
    await screen.findByText('Copied')
    expect(writeText.mock.calls[0][0]).toContain('My edited outcome')
  })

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
    vi.spyOn(window, 'confirm').mockReturnValue(true)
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
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    click('Delete endpoint')
    expect(api).toHaveBeenCalledTimes(1)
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
