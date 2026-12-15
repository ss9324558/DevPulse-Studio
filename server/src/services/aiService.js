import { ANALYSIS_CHARACTERS } from '../../../shared/limits.js'
import { analyzeInMockMode, MODULES } from './mockAi.js'

export function validateAnalysis(body, provider) {
  if (!body || Array.isArray(body) || typeof body !== 'object')
    return 'Request body must be a JSON object'
  if (!MODULES.has(body.module))
    return 'module must be code-auditor, log-analyzer, readme-gen or resume-matcher'
  if (!['gemini', 'groq'].includes(provider)) return 'x-ai-provider must be gemini or groq'
  if (typeof body.primaryInput !== 'string' || !body.primaryInput.trim())
    return 'primaryInput is required'
  for (const field of ['primaryInput', 'secondaryInput']) {
    if (body[field] !== undefined && typeof body[field] !== 'string')
      return `${field} must be a string when provided`
    if (typeof body[field] === 'string' && body[field].length > ANALYSIS_CHARACTERS)
      return `${field} must be at most ${ANALYSIS_CHARACTERS} characters`
  }
  if (body.module === 'resume-matcher' && !body.secondaryInput?.trim())
    return 'secondaryInput must contain the job description'
  return null
}

// Credentials are deliberately neither stored nor returned. Provider adapters
// are not implemented yet. Mock mode never calls a provider, even with BYOK.
export function analyze({ body, mockMode }) {
  if (!mockMode) return null
  return analyzeInMockMode(body.module, body.primaryInput, body.secondaryInput)
}
