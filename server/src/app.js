import cors from 'cors'
import express from 'express'
import rateLimit from 'express-rate-limit'
import { analyze, validateAnalysis } from './services/aiService.js'
import { readConfig } from './config.js'
import { errorBody, errorHandler, errorResponse } from './middleware/errors.js'

export function createApp({ env = process.env } = {}) {
  const app = express()
  const { mockMode, provider, clientOrigin, rateWindowMs, rateLimitMax } = readConfig(env)

  app.disable('x-powered-by')
  app.use('/api', (req, res, next) => {
    if (req.headers.origin && req.headers.origin !== clientOrigin) {
      return errorResponse(res, 403, 'FORBIDDEN', 'Origin is not allowed')
    }
    next()
  })
  app.use('/api', cors({ origin: clientOrigin, methods: ['GET', 'POST', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'x-user-api-key', 'x-ai-provider'] }))
  app.use('/api', rateLimit({
    windowMs: rateWindowMs,
    limit: rateLimitMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: errorBody('RATE_LIMITED', 'Too many requests, please try again later'),
  }))
  app.use(express.json({ limit: '100kb' }))

  app.get('/api/health', (req, res) => res.json({
    success: true,
    status: 'ok',
    mockMode,
    provider,
    uptimeSeconds: Math.round(process.uptime()),
  }))

  app.post('/api/analyze', (req, res) => {
    const selectedProvider = req.get('x-ai-provider') || provider
    const validationError = validateAnalysis(req.body, selectedProvider)
    if (validationError) return errorResponse(res, 400, 'INVALID_INPUT', validationError)
    const result = analyze({ body: req.body, mockMode })
    if (!result) return errorResponse(res, 503, 'UPSTREAM_ERROR', 'Live AI providers are not configured in this MVP')
    return res.json(result)
  })

  app.use((req, res) => errorResponse(res, 404, 'NOT_FOUND', 'Route not found'))
  app.use(errorHandler)
  return app
}
