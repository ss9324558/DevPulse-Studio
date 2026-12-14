import cors from 'cors'
import express from 'express'
import rateLimit from 'express-rate-limit'
import { REQUEST_LIMIT_BYTES } from '../../shared/limits.js'
import { analyze, validateAnalysis } from './services/aiService.js'
import { readConfig } from './config.js'
import { errorBody, errorHandler, errorResponse } from './middleware/errors.js'
import { githubRouter } from './routes/github.js'
import { mockRouter } from './routes/mock.js'
import { createMockStore } from './services/mockStore.js'

export function createApp({
  env = process.env,
  fetchImpl = globalThis.fetch,
  mockStore = createMockStore(),
} = {}) {
  const app = express()
  const { mockMode, provider, clientOrigin, rateWindowMs, rateLimitMax } = readConfig(env)

  app.disable('x-powered-by')
  app.use('/api', (req, res, next) => {
    if (req.headers.origin && req.headers.origin !== clientOrigin) {
      return errorResponse(res, 403, 'FORBIDDEN', 'Origin is not allowed')
    }
    next()
  })
  app.use(
    '/api',
    cors({
      origin: clientOrigin,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'x-user-api-key', 'x-ai-provider'],
      exposedHeaders: ['X-Mock-Hits', 'X-Mock-Latency-Ms'],
    }),
  )
  app.use(
    '/api',
    rateLimit({
      windowMs: rateWindowMs,
      limit: rateLimitMax,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: errorBody('RATE_LIMITED', 'Too many requests, please try again later'),
    }),
  )
  app.use(express.json({ limit: REQUEST_LIMIT_BYTES }))
  app.use('/api/github', githubRouter({ fetchImpl, token: env.GITHUB_TOKEN }))
  app.use('/api/mock', mockRouter(mockStore))

  app.get('/api/health', (req, res) =>
    res.json({
      success: true,
      status: 'ok',
      mockMode,
      analysisAvailable: mockMode,
      provider,
      uptimeSeconds: Math.round(process.uptime()),
    }),
  )

  app.post('/api/analyze', (req, res) => {
    const selectedProvider = req.get('x-ai-provider') || provider
    const validationError = validateAnalysis(req.body, selectedProvider)
    if (validationError) return errorResponse(res, 400, 'INVALID_INPUT', validationError)
    const result = analyze({ body: req.body, mockMode })
    if (!result)
      return errorResponse(
        res,
        503,
        'UPSTREAM_ERROR',
        'Live AI providers are not configured in this MVP',
      )
    return res.json(result)
  })

  app.use((req, res) => errorResponse(res, 404, 'NOT_FOUND', 'Route not found'))
  app.use(errorHandler)
  return app
}
