import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { query } from '../db.js'
import { signToken, authRequired } from '../auth.js'
import { ROLE_META } from '../rbac.js'
import { logAudit, clientIp } from '../audit.js'

const r = Router()

const initials = (name) => (name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'U'

// shape the user object the frontend expects
const publicUser = (u) => ({
  id: u.id, username: u.username, name: u.name, role: u.role,
  factory: u.factory_code, crossFactory: u.cross_factory,
  roleLabel: ROLE_META[u.role]?.label || u.role,
  color: ROLE_META[u.role]?.color || '#2563eb',
  initials: initials(u.name),
  mustChangePassword: !!u.must_change_password,
})

// POST /api/auth/login  { username, password } -> { token, user }
r.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body || {}
    if (!username || !password) return res.status(400).json({ error: 'username and password are required' })
    const { rows } = await query('SELECT * FROM users WHERE lower(username) = lower($1)', [String(username).trim()])
    const u = rows[0]
    // constant-ish time: always run a compare
    const ok = u ? await bcrypt.compare(password, u.password_hash) : await bcrypt.compare(password, '$2a$12$0000000000000000000000000000000000000000000000000000')
    if (!u || !ok) return res.status(401).json({ error: 'invalid username or password' })
    if (u.active === false) return res.status(403).json({ error: 'this account is disabled' })
    await logAudit(u.username, 'login', 'user', u.id, clientIp(req))
    res.json({ token: signToken(u), user: publicUser(u) })
  } catch (e) { next(e) }
})

// POST /api/auth/change-password  { currentPassword, newPassword }
// Any signed-in user may change their own password; this also clears the
// must_change_password flag (used for the forced first-login change).
r.post('/change-password', authRequired, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {}
    if (!currentPassword || !newPassword) return res.status(400).json({ error: 'current and new password are required' })
    if (String(newPassword).length < 6) return res.status(400).json({ error: 'new password must be at least 6 characters' })
    const { rows } = await query('SELECT * FROM users WHERE id = $1', [req.user.id])
    const u = rows[0]
    if (!u) return res.status(401).json({ error: 'user no longer exists' })
    const ok = await bcrypt.compare(currentPassword, u.password_hash)
    if (!ok) return res.status(401).json({ error: 'current password is incorrect' })
    if (await bcrypt.compare(newPassword, u.password_hash)) return res.status(400).json({ error: 'new password must be different from the current one' })
    const hash = await bcrypt.hash(newPassword, 12)
    const { rows: upd } = await query(
      'UPDATE users SET password_hash = $1, must_change_password = false WHERE id = $2 RETURNING *', [hash, u.id])
    await logAudit(u.username, 'password.change', 'user', u.id, clientIp(req))
    res.json({ token: signToken(upd[0]), user: publicUser(upd[0]) })
  } catch (e) { next(e) }
})

// GET /api/auth/me  (restore session from a stored token)
r.get('/me', authRequired, async (req, res, next) => {
  try {
    const { rows } = await query('SELECT * FROM users WHERE id = $1', [req.user.id])
    if (!rows[0]) return res.status(401).json({ error: 'user no longer exists' })
    res.json({ user: publicUser(rows[0]) })
  } catch (e) { next(e) }
})

export default r
