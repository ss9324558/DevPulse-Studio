import { describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import { createGithubService } from '../src/services/githubService.js'
import { request } from './http.js'

const repo = 'https://github.com/example/project'
const meta = {
  name: 'project',
  private: false,
  default_branch: 'main',
  language: 'JavaScript',
  stargazers_count: 7,
  description: 'Demo',
}
const json = (value, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
const treePath = (url) => `/api/github/tree?repoUrl=${encodeURIComponent(url)}`
const filePath = (path = 'src/index.js') =>
  `/api/github/file?repoUrl=${encodeURIComponent(repo)}&path=${encodeURIComponent(path)}`

describe('public GitHub integration', () => {
  it('retrieves public pull paths, keeps renames and requests subsequent pages using the fixed host', async () => {
    const first = json([
      { filename: 'next.js', previous_filename: 'old.js', status: 'renamed', patch: 'ignored' },
    ])
    first.headers.set('link', '<https://api.github.com/next>; rel="next"')
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json(meta))
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(json(meta))
      .mockResolvedValueOnce(json([{ filename: 'removed.js', status: 'removed' }]))
    const app = createApp({ env: {}, fetchImpl })
    const path = '/api/github/pull-files?pullUrl=' + encodeURIComponent(repo + '/pull/7/files')
    const result = await request(app, { path })
    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({ repository: 'example/project', number: 7, nextPage: 2 })
    expect(result.body.files).toEqual([
      { path: 'next.js', previousPath: 'old.js', status: 'renamed' },
    ])
    const second = await request(app, { path: path + '&page=2' })
    expect(second.body.nextPage).toBeNull()
    expect(fetchImpl.mock.calls[3][0]).toBe(
      'https://api.github.com/repos/example/project/pulls/7/files?per_page=100&page=2',
    )
  })
  it('rejects invalid pull request URLs and out-of-range pages before fetching', async () => {
    const fetchImpl = vi.fn()
    const app = createApp({ env: {}, fetchImpl })
    for (const url of [
      repo,
      repo + '/pull/0',
      repo + '/pull/2?query=yes',
      'https://example.org/a/b/pull/1',
    ]) {
      const path = '/api/github/pull-files?pullUrl=' + encodeURIComponent(url)
      expect((await request(app, { path })).status).toBe(400)
    }
    expect(
      (
        await request(app, {
          path:
            '/api/github/pull-files?pullUrl=' + encodeURIComponent(repo + '/pull/2') + '&page=31',
        })
      ).status,
    ).toBe(400)
    expect(fetchImpl).not.toHaveBeenCalled()
  })
  it('checks visibility and handles unknown pull requests and malformed file records', async () => {
    const path = '/api/github/pull-files?pullUrl=' + encodeURIComponent(repo + '/pull/5')
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ ...meta, private: true }))
      .mockResolvedValueOnce(json(meta))
      .mockResolvedValueOnce(json({}, 404))
      .mockResolvedValueOnce(json(meta))
      .mockResolvedValueOnce(json([{ status: 'renamed', filename: 'x.js' }]))
    const app = createApp({ env: {}, fetchImpl })
    expect((await request(app, { path })).status).toBe(502)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect((await request(app, { path })).status).toBe(404)
    expect((await request(app, { path })).status).toBe(502)
  })
  it('shares overlapping metadata reads and rechecks visibility on the next batch', async () => {
    const metadata = Promise.withResolvers()
    const fetchImpl = vi.fn(async (url) => {
      if (url.includes('/contents/'))
        return json({ type: 'file', size: 1, encoding: 'base64', content: 'YQ==' })
      return metadata.promise
    })
    const service = createGithubService({ fetchImpl })
    const reads = Array.from({ length: 5 }, (_, i) => service.file(repo, 'file-' + i))
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    metadata.resolve(json(meta))
    const files = await Promise.all(reads)
    expect(files.map((file) => file.path)).toEqual([
      'file-0',
      'file-1',
      'file-2',
      'file-3',
      'file-4',
    ])
    expect(fetchImpl).toHaveBeenCalledTimes(6)
    fetchImpl.mockResolvedValueOnce(json({ ...meta, private: true }))
    await expect(service.file(repo, 'file-0')).rejects.toMatchObject({ status: 502 })
    expect(fetchImpl).toHaveBeenCalledTimes(7)
  })
  it('isolates repositories and releases failed metadata reads for retry', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({}, 404))
      .mockResolvedValueOnce(json(meta))
      .mockResolvedValueOnce(json({ tree: [] }))
    const service = createGithubService({ fetchImpl })
    const results = await Promise.allSettled([
      service.tree(repo),
      service.file(repo, 'index.js'),
      service.tree(repo + '-other'),
    ])
    expect(results).toMatchObject([
      { status: 'rejected', reason: { status: 404 } },
      { status: 'rejected', reason: { status: 404 } },
      { status: 'fulfilled' },
    ])
    fetchImpl.mockResolvedValueOnce(json(meta)).mockResolvedValueOnce(json({ tree: [] }))
    await expect(service.tree(repo)).resolves.toMatchObject({ success: true })
    expect(fetchImpl).toHaveBeenCalledTimes(5)
  })
  it.each([
    'http://github.com/a/b',
    'https://evil.example/a/b',
    'https://github.com.evil.example/a/b',
    'https://user:pass@github.com/a/b',
    'https://github.com/a/b?query=1',
    'https://github.com/a/../b',
    'https://github.com/a/%2e%2e',
    'https://github.com/a/b#fragment',
    'file:///etc/passwd',
    'https://github.com/a/b/c',
  ])('rejects unsafe URL %s without an upstream request', async (url) => {
    const fetchImpl = vi.fn()
    const response = await request(createApp({ env: {}, fetchImpl }), { path: treePath(url) })
    expect(response.status).toBe(400)
    expect(fetchImpl).not.toHaveBeenCalled()
  })
  it('retrieves metadata and a bounded recursive tree using only the fixed API host', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json(meta))
      .mockResolvedValueOnce(
        json({
          truncated: false,
          tree: Array.from({ length: 105 }, (_, i) => ({ path: `src/file-${i}.js`, type: 'blob' })),
        }),
      )
    const response = await request(createApp({ env: {}, fetchImpl }), { path: treePath(repo) })
    expect(response.status).toBe(200)
    expect(response.body.tree).toHaveLength(100)
    expect(response.body.truncated).toBe(true)
    for (const [url, options] of fetchImpl.mock.calls) {
      expect(new URL(url).hostname).toBe('api.github.com')
      expect(options.redirect).toBe('error')
    }
  })
  it('fetches a UTF-8 file without following its download_url', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json(meta))
      .mockResolvedValueOnce(
        json({
          type: 'file',
          size: 4,
          encoding: 'base64',
          content: Buffer.from('test').toString('base64'),
          download_url: 'http://127.0.0.1/private',
        }),
      )
    const response = await request(createApp({ env: {}, fetchImpl }), { path: filePath() })
    expect(response.body).toMatchObject({ success: true, content: 'test', bytes: 4 })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })
  it.each([
    '../secret',
    '/absolute',
    'src/../secret',
    'src\\secret',
    'src//file',
    'src/\u0000file',
  ])('rejects invalid file path %s before fetching', async (path) => {
    const fetchImpl = vi.fn()
    const response = await request(createApp({ env: {}, fetchImpl }), { path: filePath(path) })
    expect(response.status).toBe(400)
    expect(fetchImpl).not.toHaveBeenCalled()
  })
  it('rejects private repository metadata', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ ...meta, private: true }))
    const response = await request(createApp({ env: {}, fetchImpl }), { path: treePath(repo) })
    expect(response.status).toBe(502)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
  it('enforces both declared and actual file-size limits', async () => {
    for (const file of [
      { size: 51201, content: '' },
      { size: 0, content: Buffer.alloc(51201, 65).toString('base64') },
    ]) {
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce(json(meta))
        .mockResolvedValueOnce(json({ type: 'file', encoding: 'base64', ...file }))
      expect((await request(createApp({ env: {}, fetchImpl }), { path: filePath() })).status).toBe(
        413,
      )
    }
  })
  it('rejects binary content and normalizes upstream failures', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json(meta))
      .mockResolvedValueOnce(json({ type: 'file', size: 1, encoding: 'base64', content: 'AA==' }))
    expect((await request(createApp({ env: {}, fetchImpl }), { path: filePath() })).status).toBe(
      400,
    )
    for (const fetcher of [
      vi.fn().mockRejectedValue(new Error('token-private-details')),
      vi.fn().mockResolvedValue(json({}, 403)),
      vi.fn().mockResolvedValue(new Response('invalid json')),
    ]) {
      const response = await request(createApp({ env: {}, fetchImpl: fetcher }), {
        path: treePath(repo),
      })
      expect(response.status).toBe(502)
      expect(JSON.stringify(response.body)).not.toContain('token-private-details')
    }
  })
  it('maps upstream 404 and rejects an oversized streamed response', async () => {
    expect(
      (
        await request(createApp({ env: {}, fetchImpl: async () => json({}, 404) }), {
          path: treePath(repo),
        })
      ).status,
    ).toBe(404)
    const fetchImpl = vi.fn().mockResolvedValue(new Response('x'.repeat(100001)))
    expect(
      (await request(createApp({ env: {}, fetchImpl }), { path: treePath(repo) })).status,
    ).toBe(502)
  })
})
