import { ServiceError } from './serviceError.js'
import { isRepositoryPath } from '../../../shared/repository.js'
const invalid = (message) => new ServiceError(400, 'INVALID_INPUT', message)
const upstream = () =>
  new ServiceError(
    502,
    'UPSTREAM_ERROR',
    'GitHub is unavailable or returned an unexpected response',
  )

export function parseRepository(repoUrl) {
  if (typeof repoUrl !== 'string')
    throw invalid('repoUrl must be an HTTPS GitHub owner/repository URL')
  const match = repoUrl.match(
    /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)\/([A-Za-z0-9_.-]{1,100})\/?$/,
  )
  if (!match || ['.', '..'].includes(match[2]))
    throw invalid(
      'repoUrl must be https://github.com/owner/repository without credentials, queries or fragments',
    )
  const name = match[2].replace(/\.git$/, '')
  if (!name || ['.', '..'].includes(name)) throw invalid('Repository name is invalid')
  return { owner: match[1], repo: name }
}

export function validateFilePath(path) {
  if (!isRepositoryPath(path)) throw invalid('path must be a relative repository file path')
  return path.split('/').map(encodeURIComponent).join('/')
}

async function boundedJson(response, maximum) {
  if (Number(response.headers.get('content-length')) > maximum) {
    await response.body?.cancel()
    throw upstream()
  }
  if (!response.body) throw upstream()
  const reader = response.body.getReader()
  const chunks = []
  let size = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maximum) {
        await reader.cancel()
        throw upstream()
      }
      chunks.push(Buffer.from(value))
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw upstream()
  } finally {
    reader.releaseLock()
  }
}

export function createGithubService({ fetchImpl = globalThis.fetch, token } = {}) {
  const pendingMetadata = new Map()
  async function fetchJson(path, maximum = 2_000_000, paginated = false) {
    try {
      const response = await fetchImpl(`https://api.github.com${path}`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'DevPulse-Studio',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      })
      if (response.status === 404) {
        await response.body?.cancel()
        throw new ServiceError(
          404,
          'NOT_FOUND',
          'Public GitHub repository, file or pull request was not found',
        )
      }
      if (!response.ok) {
        await response.body?.cancel()
        throw upstream()
      }
      const data = await boundedJson(response, maximum)
      if (paginated) return { data, hasNext: /rel="next"/.test(response.headers.get('link') || '') }
      return data
    } catch (error) {
      if (error instanceof ServiceError) throw error
      throw upstream()
    }
  }
  function metadata(owner, repo) {
    const path = `/repos/${owner}/${repo}`
    const key = path.toLowerCase()
    if (pendingMetadata.has(key)) return pendingMetadata.get(key)

    // Share only overlapping reads. A subsequent batch must recheck public visibility.
    const pending = fetchJson(path, 100_000)
      .then((data) => {
        if (!data || data.private !== false || typeof data.default_branch !== 'string')
          throw upstream()
        return data
      })
      .finally(() => pendingMetadata.delete(key))
    pendingMetadata.set(key, pending)
    return pending
  }
  return {
    async pullFiles(pullUrl, page = '1') {
      const match =
        typeof pullUrl === 'string' &&
        pullUrl.match(
          /^(https:\/\/github\.com\/[^/]+\/[^/]+)\/pull\/([1-9]\d{0,9})(?:\/files)?\/?$/,
        )
      if (!match) throw invalid('Enter a public GitHub pull request URL ending in /pull/123.')
      if (typeof page !== 'string' || !/^(?:[1-9]|[12]\d|30)$/.test(page))
        throw invalid('page must be an integer between 1 and 30')
      const { owner, repo } = parseRepository(match[1])
      const number = Number(match[2])
      await metadata(owner, repo)
      const path =
        '/repos/' + owner + '/' + repo + '/pulls/' + number + '/files?per_page=100&page=' + page
      const { data, hasNext } = await fetchJson(path, 2_000_000, true)
      if (!Array.isArray(data) || data.length > 100) throw upstream()
      const files = data.map((item) => {
        if (!isRepositoryPath(item?.filename) || typeof item.status !== 'string') throw upstream()
        const file = { path: item.filename, status: item.status }
        if (item.status === 'renamed') {
          if (!isRepositoryPath(item.previous_filename)) throw upstream()
          file.previousPath = item.previous_filename
        }
        return file
      })
      return {
        success: true,
        repository: owner + '/' + repo,
        number,
        files,
        nextPage: hasNext && Number(page) < 30 ? Number(page) + 1 : null,
        limitReached: page === '30' && data.length === 100,
      }
    },
    async tree(repoUrl) {
      const { owner, repo } = parseRepository(repoUrl)
      const meta = await metadata(owner, repo)
      const tree = await fetchJson(
        `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(meta.default_branch)}?recursive=1`,
      )
      if (!Array.isArray(tree.tree)) throw upstream()
      const files = []
      let bytes = 0
      for (const item of tree.tree) {
        if (
          !item ||
          typeof item.path !== 'string' ||
          !['blob', 'tree'].includes(item.type) ||
          item.mode === '120000'
        )
          continue
        const file = { path: item.path, type: item.type }
        const length = JSON.stringify(file).length
        if (files.length >= 100 || bytes + length > 22000) break
        files.push(file)
        bytes += length
      }
      return {
        success: true,
        mocked: false,
        name: String(meta.name || repo),
        description: String(meta.description || '').slice(0, 2000),
        stars: Number(meta.stargazers_count || 0),
        defaultBranch: meta.default_branch,
        language: meta.language || null,
        tree: files,
        truncated: Boolean(tree.truncated || files.length < tree.tree.length),
      }
    },
    async file(repoUrl, path) {
      const { owner, repo } = parseRepository(repoUrl)
      const encodedPath = validateFilePath(path)
      await metadata(owner, repo)
      const file = await fetchJson(`/repos/${owner}/${repo}/contents/${encodedPath}`, 150_000)
      if (
        !file ||
        file.type !== 'file' ||
        file.encoding !== 'base64' ||
        typeof file.content !== 'string'
      )
        throw invalid('Only regular text files are supported')
      if (!Number.isInteger(file.size) || file.size > 50 * 1024)
        throw new ServiceError(413, 'INVALID_INPUT', 'File exceeds the 50 KB limit')
      const content = Buffer.from(file.content.replace(/\s/g, ''), 'base64')
      if (content.length > 50 * 1024)
        throw new ServiceError(413, 'INVALID_INPUT', 'File exceeds the 50 KB limit')
      let text
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(content)
      } catch {
        throw invalid('File must contain UTF-8 text')
      }
      if (text.includes('\0')) throw invalid('Binary files are not supported')
      return { success: true, path, content: text, bytes: content.length }
    },
  }
}
