export function errorBody(code, message, details) {
  return { success: false, error: { code, message, ...(details === undefined ? {} : { details }) } }
}

export function errorResponse(res, status, code, message, details) {
  return res.status(status).json(errorBody(code, message, details))
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error)
  if (error instanceof ServiceError) {
    if (error.status === 405 && error.details?.allowedMethod)
      res.set('Allow', error.details.allowedMethod)
    return errorResponse(res, error.status, error.code, error.message, error.details)
  }
  if (error.type === 'entity.parse.failed')
    return errorResponse(res, 400, 'INVALID_INPUT', 'Request body contains malformed JSON')
  if (error.type === 'entity.too.large')
    return errorResponse(res, 413, 'INVALID_INPUT', 'Request body is too large')
  if (error.type === 'encoding.unsupported' || error.type === 'charset.unsupported') {
    return errorResponse(res, 415, 'INVALID_INPUT', 'Unsupported request encoding')
  }
  return errorResponse(res, 500, 'INTERNAL_ERROR', 'Unexpected server error')
}
import { ServiceError } from '../services/serviceError.js'
