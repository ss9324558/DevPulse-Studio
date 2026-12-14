import { Router } from 'express'
import { createGithubService } from '../services/githubService.js'
export function githubRouter(options) {
  const router = Router()
  const service = createGithubService(options)
  router.get('/pull-files', (req, res, next) =>
    service.pullFiles(req.query.pullUrl, req.query.page).then((result) => res.json(result), next),
  )
  router.get('/tree', (req, res, next) =>
    service.tree(req.query.repoUrl).then((result) => res.json(result), next),
  )
  router.get('/file', (req, res, next) =>
    service.file(req.query.repoUrl, req.query.path).then((result) => res.json(result), next),
  )
  return router
}
