import { groupLogErrors } from '../../../shared/logs.js'

const MODULES = new Set(['code-auditor', 'log-analyzer', 'readme-gen', 'resume-matcher'])
const section = (title, severity, content) => ({ title, severity, content })
const envelope = (module, summary, score, sections, extra = {}) => ({
  success: true,
  mocked: true,
  module,
  summary,
  score,
  sections,
  ...extra,
})

function codeAuditResponse(input) {
  const findings = []
  const patterns = [
    [
      /(?:api[_-]?key|secret|password|token)\s*[:=]\s*['"][^'"]+['"]/i,
      'Hardcoded credential pattern',
      'high',
      'Move credential literals into server runtime configuration. Rotate any real value and add a regression check that secrets are absent from source.',
    ],
    [
      /\beval\s*\(|\bnew\s+Function\s*\(/,
      'Dynamic code execution',
      'critical',
      'Replace dynamic evaluation with an explicit parser or a map of allowed operations. Test that untrusted input cannot execute code.',
    ],
    [
      /(?:\.query\s*\(|\bSELECT\b)[^\n]*(?:\+|\$\{)/i,
      'Possible SQL interpolation',
      'high',
      'Use parameterized queries and validate identifiers against an allowlist. Check authorization separately from query safety.',
    ],
    [
      /\b(?:exec|execSync)\s*\([^\n]*(?:req\.|input|\+|\$\{)/,
      'Possible shell injection',
      'critical',
      'Avoid constructing shell commands from input. Prefer an executable and an argument array with shell disabled.',
    ],
    [
      /\.innerHTML\s*=/,
      'Untrusted HTML sink',
      'high',
      'Render user content as text. If HTML is required, sanitize it with a maintained sanitizer and test malicious markup.',
    ],
  ]
  for (const [pattern, title, severity, content] of patterns)
    if (pattern.test(input)) findings.push(section(title, severity, content))
  return envelope(
    'code-auditor',
    findings.length
      ? `${findings.length} common risk pattern(s) found. Verify each finding in context.`
      : 'No supported risk patterns matched. Authorization, business logic and dependencies still require review.',
    Math.max(10, 90 - findings.length * 18),
    [
      ...(findings.length
        ? findings
        : [
            section(
              'Pattern checks',
              'info',
              'No supported patterns matched. This heuristic result does not establish that the code is secure.',
            ),
          ]),
      section(
        'Verification checklist',
        'info',
        'Add regression tests for input boundaries and access control. Review call sites and run the application test suite before shipping.',
      ),
    ],
  )
}

function logAnalysisResponse(trace) {
  const groups = groupLogErrors(trace)
  const input = groups.top[0]?.message ?? trace
  const recurrence =
    groups.count > 1
      ? [
          section(
            'Error frequency',
            'info',
            [
              `${groups.count} error lines in ${groups.distinct} groups. Ranked by frequency, then first occurrence.`,
              ...groups.top.map(
                (group) =>
                  `${group.count}× · first line ${group.firstLine}, last line ${group.lastLine}`,
              ),
            ].join('\n\n'),
          ),
        ]
      : []
  if (/\blisten\b.*\b(?:EPERM|EACCES)\b/i.test(input)) {
    return envelope(
      'log-analyzer',
      'The operating environment denied permission to open a listener.',
      75,
      [
        ...recurrence,
        section(
          'Listener permission denied',
          'high',
          'Check which interface and port the application requested and whether this runtime allows local listeners.',
        ),
        section(
          'Verification',
          'info',
          'Test the route in process, then repeat the HTTP check in a runtime that supports local networking.',
        ),
      ],
    )
  }
  let cause = 'Application error',
    explanation =
      'Capture the first application stack frame, failing input, request identifier and runtime version.'
  let patch =
    'function requireValue(value) {\n  if (value == null) throw new TypeError("Required value is missing")\n  return value\n}'
  if (/\.(?:filter|map|reduce|forEach) is not a function/i.test(input)) {
    cause = 'Unexpected collection type'
    explanation =
      'Inspect the value before the array operation. Check whether a response object wraps the expected list or contains a different shape.'
    patch =
      'function requireList(value) {\n  if (!Array.isArray(value)) throw new TypeError("Expected a list")\n  return value\n}'
  } else if (/ETIMEDOUT|timeout|timed out/i.test(input)) {
    cause = 'Upstream timeout'
    explanation =
      'The dependency did not respond within the deadline. Check service health and timeout budgets before adding bounded retries for idempotent operations.'
    patch =
      'async function fetchWithDeadline(url) {\n  const response = await fetch(url, { signal: AbortSignal.timeout(5000) })\n  if (!response.ok) throw new Error("Upstream request failed")\n  return response.json()\n}'
  } else if (/ECONNREFUSED|connection refused/i.test(input)) {
    cause = 'Connection refused'
    explanation =
      'Check that the target service is listening on the expected port and interface. Verify service discovery and container network configuration.'
    patch =
      'async function checkDependency(url) {\n  try { return await fetch(url, { signal: AbortSignal.timeout(3000) }) }\n  catch { throw new Error("Dependency unavailable. Check its health and port configuration.") }\n}'
  } else if (/ENOTFOUND|EAI_AGAIN|DNS/i.test(input)) {
    cause = 'DNS resolution failure'
    explanation =
      'Verify the configured hostname and resolver reachability. Check DNS from the same runtime network as the failing process.'
    patch =
      'function validateServiceUrl(value) {\n  const url = new URL(value)\n  if (url.protocol !== "https:") throw new Error("HTTPS is required")\n  return url.toString()\n}'
  } else if (/TypeError|undefined|null/i.test(input)) {
    cause = 'Missing or unexpected value'
    explanation =
      'Trace where the value is created and validate the boundary before property access. Check upstream response shape changes.'
  }
  return envelope(
    'log-analyzer',
    `${cause} is the leading pattern in this trace. Confirm it with runtime evidence.`,
    cause === 'Application error' ? 40 : 75,
    [
      ...recurrence,
      section('Likely cause', 'high', explanation),
      section(
        'Safe fix sequence',
        'info',
        'Reproduce the failure with sanitized input. Inspect dependency health and the first application frame. Add a focused regression test, apply a small fix and monitor error rate and latency.',
      ),
      section(
        'Proposed patch template',
        'medium',
        `Adapt this template to your application and test it.\n\n\`\`\`js\n${patch}\n\`\`\``,
      ),
    ],
    {
      suggestedAction: {
        label: 'Verify fix security',
        targetModule: 'code-auditor',
        payload: patch,
      },
    },
  )
}

function readmeResponse(input, context) {
  let repo = {}
  try {
    repo = JSON.parse(context || '{}') || {}
  } catch {
    /* Free-text context is optional. */
  }
  const name = typeof repo.name === 'string' ? repo.name.slice(0, 100) : 'Developer project'
  const paths = Array.isArray(repo.tree)
    ? repo.tree
        .filter((file) => file && typeof file.path === 'string')
        .slice(0, 25)
        .map((file) => file.path.slice(0, 200))
    : []
  const diagram =
    'flowchart LR\nClient["Client"]\nAPI["API server"]\nService["Application services"]\nClient --> API\nAPI --> Service'
  return envelope(
    'readme-gen',
    `Documentation draft for ${name}. Commands and architecture are templates to verify against the repository.`,
    70,
    [
      section(
        'README draft',
        'info',
        `# ${name}\n\n${input}\n\n## Repository overview\n\n${paths.length ? paths.map((path) => `- ${path}`).join('\n') : 'Add the main entrypoints and their responsibilities.'}\n\n## Getting started\n\nInspect the package manifests and configure environment variables from the example file. Install dependencies using the repository lockfile.\n\n## Development and verification\n\nDocument the actual development, test and build commands from the repository manifests.\n\n## Configuration\n\nList required variables with placeholder values. Keep real credentials outside version control.\n\n## Architecture\n\nThe diagram is a generic client/API/services starting point. Review and replace it to reflect this repository.\n\n## Contributing\n\nDescribe local checks and the pull request workflow. Add a license only after the owner chooses one.`,
      ),
      section(
        'Review before publishing',
        'medium',
        'The mock generator lists supplied paths and creates a generic documentation template. It does not inspect every file or infer authoritative run commands.',
      ),
    ],
    { diagram },
  )
}

const skills = [
  ['JavaScript', /\bjavascript\b|(?<![.\w])js\b/i],
  ['TypeScript', /\btypescript\b|(?<![.\w])ts\b/i],
  ['React', /\breact(?:\.js)?\b/i],
  ['Node.js', /\bnode(?:\.js|js)?\b/i],
  ['Python', /\bpython\b/i],
  ['Java', /\bjava\b/i],
  ['Go', /\bgolang\b|\bgo\b/i],
  ['SQL', /\bsql\b/i],
  ['PostgreSQL', /\bpostgres(?:ql)?\b/i],
  ['Docker', /\bdocker\b/i],
  ['Kubernetes', /\bkubernetes\b|\bk8s\b/i],
  ['Git', /\bgit\b/i],
  ['AWS', /\baws\b/i],
  ['Azure', /\bazure\b/i],
  ['Testing', /\btest(?:ing|s)?\b|\bvitest\b|\bjest\b/i],
  ['CI/CD', /\bci\s*\/\s*cd\b|continuous integration/i],
  ['REST', /\brest(?:ful)?\b/i],
  ['GraphQL', /\bgraphql\b/i],
  ['HTML', /\bhtml\b/i],
  ['CSS', /\bcss\b/i],
  ['Redis', /\bredis\b/i],
  ['MongoDB', /\bmongodb\b/i],
]
function resumeResponse(resume, jd) {
  const required = skills.filter(([, pattern]) => pattern.test(jd))
  const matched = required.filter(([, pattern]) => pattern.test(resume)).map(([name]) => name)
  const missing = required.filter(([, pattern]) => !pattern.test(resume)).map(([name]) => name)
  const score = required.length ? Math.round((matched.length / required.length) * 100) : 0
  return envelope(
    'resume-matcher',
    required.length
      ? `${matched.length} of ${required.length} recognized job skill keywords appear in the resume.`
      : 'No supported skill keywords were recognized. A keyword score cannot assess this description meaningfully.',
    score,
    [
      section('Matched keywords', 'info', matched.join(', ') || 'No recognized overlap.'),
      section(
        'Missing keywords',
        missing.length ? 'medium' : 'info',
        missing.join(', ') || 'No additional recognized keywords.',
      ),
      section(
        'Tailored bullet template',
        'info',
        `Used ${matched.slice(0, 3).join(', ') || '[skills you actually used]'} to deliver [your actual project outcome], improving [a measured result you can support].`,
      ),
      section(
        'Interpretation',
        'medium',
        'This demonstration compares a fixed vocabulary. It is not an ATS prediction. Keywords do not establish proficiency. Add missing skills only when supported by actual experience.',
      ),
    ],
  )
}
export function analyzeInMockMode(module, primaryInput, secondaryInput = '') {
  switch (module) {
    case 'code-auditor':
      return codeAuditResponse(primaryInput)
    case 'log-analyzer':
      return logAnalysisResponse(primaryInput)
    case 'readme-gen':
      return readmeResponse(primaryInput, secondaryInput)
    case 'resume-matcher':
      return resumeResponse(primaryInput, secondaryInput)
    default:
      return null
  }
}
export { MODULES }
