const MODULES = new Set(['code-auditor', 'log-analyzer'])

function codeAuditResponse(primaryInput) {
  const hasSecrets = /(api[_-]?key|secret|password|token)\s*[:=]/i.test(primaryInput)
  return {
    success: true,
    mocked: true,
    module: 'code-auditor',
    summary: hasSecrets
      ? 'Potential credential exposure detected. Move secrets to runtime configuration and rotate the exposed value.'
      : 'The sample passed the deterministic checks. Review input validation, authorization, and dependency boundaries before shipping.',
    score: hasSecrets ? 42 : 86,
    sections: [
      { title: 'Security review', severity: hasSecrets ? 'high' : 'info', content: hasSecrets ? 'A credential-like assignment appears in the submitted code.' : 'No credential-like assignment was found by the mock checks.' },
      { title: 'Next step', severity: 'medium', content: 'Run the production test suite and review the changed code with a human reviewer.' },
    ],
    suggestedAction: { label: 'Review the findings', targetModule: 'code-auditor', payload: '' },
  }
}

function logAnalysisResponse(primaryInput) {
  const mentionsNetwork = /(timeout|econnrefused|connection refused|enotfound)/i.test(primaryInput)
  return {
    success: true,
    mocked: true,
    module: 'log-analyzer',
    summary: mentionsNetwork
      ? 'The trace points to a network dependency that is unavailable or timing out.'
      : 'The trace needs more runtime context, but the first debugging step is to isolate the failing request and reproduce it locally.',
    score: mentionsNetwork ? 78 : 60,
    sections: [
      { title: 'Likely cause', severity: mentionsNetwork ? 'high' : 'medium', content: mentionsNetwork ? 'Check service health, DNS, credentials, and timeout settings for the upstream dependency.' : 'Capture the first application frame, request identifiers, and the failing input.' },
      { title: 'Safe fix sequence', severity: 'info', content: 'Reproduce the failure, add a focused regression test, then deploy with observability enabled.' },
    ],
    suggestedAction: { label: 'Verify a patch', targetModule: 'code-auditor', payload: 'Paste the proposed patch here for a security review.' },
  }
}

export function analyzeInMockMode(module, primaryInput) {
  if (!MODULES.has(module)) return null
  return module === 'code-auditor' ? codeAuditResponse(primaryInput) : logAnalysisResponse(primaryInput)
}

export { MODULES }
