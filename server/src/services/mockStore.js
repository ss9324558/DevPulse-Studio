import { randomUUID } from 'node:crypto'
import { ServiceError } from './serviceError.js'
import { compileMock, generatePayload, checkPayload } from './mockContract.js'

// An endpoint lives in this process only. Lookup checks the requested ID in
// constant average time. Registration reclaims expired entries within the cap.
export function createMockStore({
  clock = Date.now,
  ttlMs = 30 * 60 * 1000,
  capacity = 100,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const entries = new Map()
  function get(id) {
    const entry = entries.get(id)
    if (!entry || entry.expiresAt <= clock()) {
      entries.delete(id)
      throw new ServiceError(404, 'NOT_FOUND', 'Mock endpoint was not found or has expired')
    }
    return entry
  }
  return {
    register(body) {
      const config = compileMock(body)
      const now = clock()
      for (const [id, entry] of entries) if (entry.expiresAt <= now) entries.delete(id)
      if (entries.size >= capacity)
        throw new ServiceError(429, 'RATE_LIMITED', 'Maximum active mock endpoints reached')
      const id = randomUUID(),
        expiresAt = now + ttlMs
      entries.set(id, { ...config, expiresAt, hits: 0 })
      return {
        success: true,
        endpointId: id,
        url: `/api/mock/live/${id}`,
        expiresAt: new Date(expiresAt).toISOString(),
      }
    },
    async invoke(id, method) {
      const entry = get(id)
      if (entry.method !== method)
        throw new ServiceError(405, 'INVALID_INPUT', `Endpoint requires ${entry.method}`, {
          allowedMethod: entry.method,
        })
      const start = performance.now()
      await sleep(entry.delayMs)
      // Re-check after delay so deleted or expired endpoints cannot respond.
      if (get(id) !== entry)
        throw new ServiceError(404, 'NOT_FOUND', 'Mock endpoint is unavailable')
      entry.hits += 1
      const payload = generatePayload(entry, clock)
      return {
        payload,
        statusCode: entry.statusCode,
        hits: entry.hits,
        latencyMs: Math.round(performance.now() - start),
      }
    },
    validate(body) {
      if (typeof body?.endpointId !== 'string')
        throw new ServiceError(400, 'INVALID_INPUT', 'endpointId is required')
      const entry = get(body.endpointId)
      const start = performance.now()
      const verdict = checkPayload(entry, body.payload)
      return {
        success: true,
        ...verdict,
        latencyMs: Math.round((performance.now() - start) * 1000) / 1000,
        hits: entry.hits,
      }
    },
    delete(id) {
      get(id)
      entries.delete(id)
      return { success: true }
    },
  }
}
