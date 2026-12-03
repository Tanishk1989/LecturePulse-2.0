import type {RequestHandler} from 'express'

export function validateStatus(allowed: readonly string[]): RequestHandler {
  return (req, res, next) => {
    const status = req.body?.status
    if (status !== undefined && (typeof status !== 'string' || !allowed.includes(status))) {
      res.status(400).json({error: 'Invalid processing status.'})
      return
    }
    next()
  }
}
