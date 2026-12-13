import cors from 'cors'
import express from 'express'
import rateLimit from 'express-rate-limit'
import { analyzeInMockMode, MODULES } from './services/mockAi.js'

const MAX_INPUT_LENGTH = 30_000

function errorResponse(res, status, code, message, details) {
  return res.status(status).json({ success: false, error: { code, message, ...(details ? { details } : {}) } })
}

export function createApp({ env = process.env } = {}) {
  const app = express()
  const mockMode = String(env.USE_MOCK_AI ?? 'true').toLowerCase() === 'true'
  const provider = env.AI_PROVIDER || 'gemini'
  const clientOrigin = env.CLIENT_URL || env.CLIENT_ORIGIN || 'http://localhost:5173'

  app.disable('x-powered-by')
  app.use(cors({ origin: clientOrigin }))
  app.use(express.json({ limit: '100kb' }))
  app.use(rateLimit({
    windowMs: Number(env.RATE_LIMIT_WINDOW_MS || 60_000),
    limit: Number(env.RATE_LIMIT_MAX_REQUESTS || env.RATE_LIMIT_MAX || 60),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  }))

  app.get('/api/health', (req, res) => res.json({
    success: true,
    status: 'ok',
    mockMode,
    provider,
    uptimeSeconds: Math.round(process.uptime()),
  }))

  app.post('/api/analyze', (req, res) => {
    const { module, primaryInput, secondaryInput } = req.body || {}
    if (!MODULES.has(module)) return errorResponse(res, 400, 'INVALID_INPUT', 'module must be code-auditor or log-analyzer')
    if (typeof primaryInput !== 'string' || primaryInput.trim().length === 0) return errorResponse(res, 400, 'INVALID_INPUT', 'primaryInput is required')
    if (primaryInput.length > MAX_INPUT_LENGTH) return errorResponse(res, 400, 'INVALID_INPUT', `primaryInput must be at most ${MAX_INPUT_LENGTH} characters`)
    if (secondaryInput !== undefined && typeof secondaryInput !== 'string') return errorResponse(res, 400, 'INVALID_INPUT', 'secondaryInput must be a string when provided')
    if (typeof secondaryInput === 'string' && secondaryInput.length > MAX_INPUT_LENGTH) return errorResponse(res, 400, 'INVALID_INPUT', `secondaryInput must be at most ${MAX_INPUT_LENGTH} characters`)

    if (!mockMode) return errorResponse(res, 503, 'UPSTREAM_ERROR', 'Live AI providers are not configured in this MVP')
    return res.json(analyzeInMockMode(module, primaryInput))
  })

  app.use((req, res) => errorResponse(res, 404, 'NOT_FOUND', 'Route not found'))
  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && 'body' in err) return errorResponse(res, 400, 'INVALID_INPUT', 'Request body contains malformed JSON')
    if (err.type === 'entity.too.large') return errorResponse(res, 413, 'INVALID_INPUT', 'Request body is too large')
    return errorResponse(res, 500, 'INTERNAL_ERROR', 'Unexpected server error')
  })
  return app
}
