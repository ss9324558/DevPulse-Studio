import { describe, expect, it } from 'vitest'
import { analyzeInMockMode } from '../src/services/mockAi.js'
import { createApp } from '../src/app.js'
import { request } from './http.js'
import { groupLogErrors } from '../../shared/logs.js'

describe('module behavior', () => {
  it('groups structured log messages across timestamps and request IDs', () => {
    const trace = [
      { time: 1, level: 'info', message: 'ready', error: null },
      {
        time: 2,
        level: 'error',
        code: 'ETIMEDOUT',
        message: 'orders unavailable',
        requestId: 'first',
      },
      { time: 3, level: 50, code: 'ETIMEDOUT', msg: 'orders unavailable', requestId: 'second' },
    ]
      .map((record) => JSON.stringify(record))
      .join('\n')
    expect(groupLogErrors(trace)).toMatchObject({
      count: 2,
      distinct: 1,
      top: [{ firstLine: 2, lastLine: 3 }],
    })
    expect(analyzeInMockMode('log-analyzer', trace).summary).toContain('Upstream timeout')
  })
  it('ranks repeated errors ahead of an earlier isolated timeout and omits raw messages from reports', () => {
    const trace = [
      'Error: connect ETIMEDOUT other',
      '2026-01-10T10:00:00Z TypeError: repository.tree.filter is not a function requestId=alpha',
      '   at renderError (view.js:15:4)',
      '2026-01-10T10:00:05Z TypeError: repository.tree.filter is not a function requestId=beta',
      'INFO background job completed',
    ].join('\r\n')
    const result = analyzeInMockMode('log-analyzer', trace)
    expect(result.summary).toContain('Unexpected collection type')
    expect(result.sections[0].content).toContain('3 error lines in 2 groups')
    expect(result.sections[0].content).toContain('2× · first line 2, last line 4')
    expect(result.suggestedAction.payload).toContain('Array.isArray')
    expect(JSON.stringify(result)).not.toContain('requestId')
  })
  it('recognizes listener permission failures without proposing an unrelated patch', () => {
    const result = analyzeInMockMode(
      'log-analyzer',
      'Error: listen EPERM: operation not permitted 127.0.0.1',
    )
    expect(result.summary).toContain('permission')
    expect(result.suggestedAction).toBeUndefined()
  })
  it('bounds frequency output, keeps status codes distinct and breaks ties by line order', () => {
    const lines = Array.from({ length: 1000 }, (_, i) => 'ERROR status ' + (400 + (i % 20)))
    const result = groupLogErrors(lines.join('\n'))
    expect(result).toMatchObject({ count: 1000, distinct: 20 })
    expect(result.top).toHaveLength(10)
    expect(result.top[0]).toMatchObject({
      message: 'ERROR status 400',
      count: 50,
      firstLine: 1,
      lastLine: 981,
    })
    expect(groupLogErrors('INFO ready').top).toEqual([])
  })
  it.each([
    ['const password = "demo"', 'Hardcoded credential pattern'],
    ['eval(input)', 'Dynamic code execution'],
    ['db.query("SELECT * FROM users WHERE id=" + req.query.id)', 'Possible SQL interpolation'],
    ['exec(req.body.command)', 'Possible shell injection'],
    ['element.innerHTML = input', 'Untrusted HTML sink'],
  ])('detects a supported risk in %s', (input, title) => {
    expect(
      analyzeInMockMode('code-auditor', input).sections.some((section) => section.title === title),
    ).toBe(true)
  })
  it('does not classify an environment lookup as a hardcoded credential', () => {
    expect(
      analyzeInMockMode('code-auditor', 'const token = process.env.TOKEN').sections.some(
        (section) => section.title === 'Hardcoded credential pattern',
      ),
    ).toBe(false)
  })
  it.each([
    ['ETIMEDOUT', 'timeout'],
    ['ECONNREFUSED', 'refused'],
    ['ENOTFOUND', 'DNS'],
    ['TypeError at file.js:2', 'value'],
    ['Something broke', 'Application error'],
  ])('diagnoses %s and provides a nonempty patch', (input, expected) => {
    const result = analyzeInMockMode('log-analyzer', input)
    expect(result.summary.toLowerCase()).toContain(expected.toLowerCase())
    expect(result.suggestedAction.payload).not.toContain('Paste the proposed')
    expect(result.suggestedAction.targetModule).toBe('code-auditor')
  })
  it('generates documentation with supplied repository context and diagram source', async () => {
    const response = await request(createApp({ env: {} }), {
      method: 'POST',
      path: '/api/analyze',
      body: {
        module: 'readme-gen',
        primaryInput: 'A test project',
        secondaryInput: JSON.stringify({ name: 'my-project', tree: [{ path: 'src/index.js' }] }),
      },
    })
    expect(response.status).toBe(200)
    expect(response.body.sections[0].content).toContain('src/index.js')
    expect(response.body.diagram).toContain('flowchart LR')
  })
  it('compares skills without fabricating experience', async () => {
    const response = await request(createApp({ env: {} }), {
      method: 'POST',
      path: '/api/analyze',
      body: {
        module: 'resume-matcher',
        primaryInput: 'React and Node.js developer',
        secondaryInput: 'React, Node.js, Docker and SQL',
      },
    })
    expect(response.status).toBe(200)
    expect(response.body.score).toBe(50)
    expect(response.body.sections[1].content).toContain('Docker')
    expect(response.body.sections[2].content).toContain('[your actual project outcome]')
  })
  it('requires the job description and handles unrecognized vocabulary', () => {
    const result = analyzeInMockMode('resume-matcher', 'Unusual skills', 'Unusual description')
    expect(result.score).toBe(0)
    expect(result.summary).toContain('cannot assess')
  })
  it('keeps Node.js distinct from the standalone JavaScript abbreviation', () => {
    const result = analyzeInMockMode('resume-matcher', 'Node.js', 'Node.js and JavaScript')
    expect(result.score).toBe(50)
  })
  it('tolerates malformed optional repository metadata', () => {
    const result = analyzeInMockMode(
      'readme-gen',
      'Example',
      '{"tree":[null,42,{"unexpected":true}]}',
    )
    expect(result.success).toBe(true)
    expect(result.sections[0].content).not.toContain('undefined')
  })
})
