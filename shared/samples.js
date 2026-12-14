export const repositorySample = {
  success: true,
  mocked: true,
  name: 'devpulse-demo',
  description: 'A small React and Express developer workspace.',
  stars: 12,
  defaultBranch: 'main',
  language: 'JavaScript',
  truncated: false,
  tree: [
    { path: 'client/src/App.jsx', type: 'blob' },
    { path: 'server/src/app.js', type: 'blob' },
    { path: 'package.json', type: 'blob' },
  ],
}
export const sampleFiles = {
  'client/src/App.jsx': 'export default function App() { return <main>Developer workspace</main> }',
  'server/src/app.js': 'app.get("/health", (req, res) => res.json({ status: "ok" }))',
  'package.json': '{"name":"devpulse-demo","scripts":{"dev":"vite","test":"vitest"}}',
}
export const mockSchemaSample = {
  name: 'users-api',
  method: 'GET',
  delayMs: 0,
  statusCode: 200,
  count: 3,
  schema: { id: 'uuid', name: 'fullName', email: 'email', role: ['admin', 'member', 'viewer'] },
}

export const modules = {
  'api-compare': {
    label: 'API Compatibility',
    icon: '±',
    description:
      'Compare two JSON responses to catch changes that could break your client. Both inputs stay in this tab.',
    sample: JSON.stringify(
      {
        user: { id: 101, name: 'Avery', email: 'avery@example.com' },
        orders: [{ id: 17, total: 49.99 }],
      },
      null,
      2,
    ),
    secondarySample: JSON.stringify(
      {
        user: { id: '101', fullName: 'Avery' },
        orders: [{ id: 17, total: 49.99, currency: 'USD' }],
      },
      null,
      2,
    ),
  },
  'code-auditor': {
    label: 'Code Auditor',
    icon: '</>',
    description: 'Review snippets and PR diffs for common security patterns.',
    primaryLabel: 'Code or diff',
    placeholder: 'Paste code or a PR diff…',
    sample: 'const password = "demo-only"\nfunction render(input) { return eval(input) }',
    safeSample:
      'export function add(a, b) {\n  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new TypeError("Numbers required")\n  return a + b\n}',
  },
  'change-impact': {
    label: 'Change Impact',
    icon: '↗',
    description: 'Choose a file to see which modules import it directly or through other files.',
  },
  'log-analyzer': {
    label: 'Log Analyzer',
    icon: '⌁',
    description: 'Group repeated errors and investigate the most frequent failure.',
    primaryLabel: 'Log or stack trace',
    placeholder: 'Paste incident logs…',
    sample: [
      '2026-01-10T08:00:00Z Error: connect ETIMEDOUT api.internal requestId=101',
      '    at fetchData (src/client.js:42:11)',
      '2026-01-10T08:00:03Z Error: connect ECONNREFUSED localhost:5000',
      '2026-01-10T08:00:05Z Error: connect ETIMEDOUT api.internal requestId=102',
    ].join('\n'),
  },
  'readme-gen': {
    label: 'README Generator',
    icon: '▤',
    description:
      'Explore a public GitHub repository, draft documentation, and audit selected files.',
    primaryLabel: 'Repository summary',
    placeholder: 'Describe the project, or fetch a public repository…',
    sample: repositorySample.description,
    secondarySample: JSON.stringify(repositorySample, null, 2),
  },
  'resume-matcher': {
    label: 'Resume Matcher',
    icon: '◎',
    description:
      'Compare developer skills with a job description and draft evidence-based improvements.',
    primaryLabel: 'Resume text',
    secondaryLabel: 'Job description',
    placeholder: 'Paste your resume…',
    sample:
      'Developer with experience in JavaScript, React, Node.js, Git and REST APIs. Built an internal dashboard used by a team of six.',
    secondarySample:
      'We need a developer with React, Node.js, TypeScript, Docker, SQL and automated testing experience.',
  },
  'api-mocker': {
    label: 'API Mocker',
    icon: '{}',
    description: 'Create temporary endpoints with generated data and test their contracts.',
    sample: JSON.stringify(mockSchemaSample, null, 2),
  },
}
