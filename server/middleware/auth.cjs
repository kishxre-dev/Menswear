const { createHash, timingSafeEqual } = require('node:crypto')

function httpError(message, status = 400) {
  const e = Error(message)
  e.status = status
  return e
}

function rateLimit(map, key, max, windowMs) {
  const now = Date.now()
  for (const [id, times] of map) {
    if (times.at(-1) <= now - windowMs) map.delete(id)
  }
  const recent = (map.get(key) || []).filter((time) => time > now - windowMs)
  if (recent.length >= max) {
    const seconds = Math.ceil((recent[0] + windowMs - now) / 1000)
    const error = httpError('Too many attempts. Try again in ' + seconds + ' seconds.', 429)
    error.retryAfter = seconds
    throw error
  }
  recent.push(now)
  map.set(key, recent)
}

const sha256 = (s) => createHash('sha256').update(String(s)).digest()

function createAuthMiddleware({ pool, adminKey, members }) {
  function audit(actor, action, target, outcome = 'success') {
    pool
      .query('INSERT INTO audit_logs (actor, action, target, outcome) VALUES ($1, $2, $3, $4)', [
        actor,
        action,
        target,
        outcome,
      ])
      .catch(() => {})
  }

  function verifyAdminKey(input) {
    if (typeof input !== 'string' || !input) return false
    return timingSafeEqual(sha256(input), sha256(adminKey))
  }

  async function identifyAdmin(req) {
    const sid = (req.headers.cookie || '').match(/(?:^|; *)oh_admin_session=([a-f0-9]{64})(?:;|$)/)?.[1] || ''
    if (sid) {
      const { rows } = await pool.query('SELECT sid FROM admin_sessions WHERE sid = $1 AND expires > $2', [
        sid,
        Date.now(),
      ])
      if (rows.length > 0) return { sid, authenticated: true, role: 'admin', actor: 'admin' }
    }
    if (members) {
      const { uid } = await members.identify(req)
      if (uid) {
        const { rows } = await pool.query('SELECT role FROM members WHERE uid = $1', [uid])
        if (rows[0]?.role === 'admin') {
          return { sid: '', authenticated: true, role: 'admin', actor: uid }
        }
        return { sid: '', authenticated: false, role: rows[0]?.role || 'customer', actor: uid }
      }
    }
    return { sid: '', authenticated: false, role: null, actor: null }
  }

  function setAdminCookie(res, value, maxAge) {
    const prev = res.getHeader('Set-Cookie')
    const cookie =
      'oh_admin_session=' +
      value +
      '; HttpOnly; Path=/; SameSite=Strict; Max-Age=' +
      maxAge +
      (process.env.PUBLIC_URL ? '; Secure' : '')
    if (!prev) res.setHeader('Set-Cookie', cookie)
    else if (Array.isArray(prev)) res.setHeader('Set-Cookie', [...prev, cookie])
    else res.setHeader('Set-Cookie', [prev, cookie])
  }

  async function requireAdmin(req) {
    const identity = await identifyAdmin(req)
    if (!identity.authenticated) {
      if (identity.role === 'customer') {
        throw httpError('Admin access required. Customer accounts are not authorized.', 403)
      }
      throw httpError('Admin session expired. Please sign in again.', 401)
    }
    return identity
  }

  return {
    audit,
    verifyAdminKey,
    identifyAdmin,
    setAdminCookie,
    requireAdmin,
  }
}

module.exports = { httpError, rateLimit, createAuthMiddleware }
