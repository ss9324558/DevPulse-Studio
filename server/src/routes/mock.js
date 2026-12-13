import { Router } from 'express'
export function mockRouter(store) {
  const router = Router()
  router.post('/register', (req, res) => res.status(201).json(store.register(req.body)))
  router.post('/validate', (req, res) => res.json(store.validate(req.body)))
  router.all('/live/:endpointId', (req, res, next) => {
    store.invoke(req.params.endpointId, req.method).then((result) => {
      res
        .set('X-Mock-Hits', String(result.hits))
        .set('X-Mock-Latency-Ms', String(result.latencyMs))
        .status(result.statusCode)
        .json(result.payload)
    }, next)
  })
  router.delete('/:endpointId', (req, res) => res.json(store.delete(req.params.endpointId)))
  return router
}
