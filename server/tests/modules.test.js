import { describe, expect, it } from 'vitest'
import { analyzeInMockMode } from '../src/services/mockAi.js'
import { createApp } from '../src/app.js'
import { request } from './http.js'

describe('module behavior', () => {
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
