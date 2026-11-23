import { query } from './db.js'

// Best-effort client IP (works behind the static-serve proxy when trust proxy is on).
export const clientIp = (req) => {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
  return xff || req.ip || req.socket?.remoteAddress || null
}

// Append an immutable audit event. Never throws (auditing must not break the request).
export const logAudit = (actor, action, entity, entityId, ip = null) =>
  query(
    'INSERT INTO audit_log(actor, action, entity, entity_id, ip) VALUES ($1,$2,$3,$4,$5)',
    [actor || null, action, entity || null, entityId == null ? null : String(entityId), ip || null]
  ).catch(() => {})
