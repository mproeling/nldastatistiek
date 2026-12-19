const jwt = require('jsonwebtoken')
const { pool } = require('../db')

const JWT_SECRET = process.env.JWT_SECRET || 'change_this_in_production'

// Verifies the Bearer token from the Authorization header and attaches the decoded payload to req.user.
async function require_auth(req, res, next) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Niet geautoriseerd' })
  }

  try {
    req.user = jwt.verify(header.slice(7), JWT_SECRET)
    const uid = Number(req.user.id)
    if (!Number.isFinite(uid)) {
      return res.status(401).json({ error: 'Ongeldige of verlopen token' })
    }
    req.user.id = uid
    if (!req.user.role) {
      const { rows } = await pool.query('SELECT role FROM users WHERE id = $1', [req.user.id])
      req.user.role = rows[0]?.role === 'admin' ? 'admin' : 'student'
    }
    next()
  } catch {
    res.status(401).json({ error: 'Ongeldige of verlopen token' })
  }
}

function require_admin(req, res, next) {
  const role = req.user?.role || 'student'
  if (role !== 'admin') {
    return res.status(403).json({ error: 'Alleen beheerders' })
  }
  next()
}

module.exports = { require_auth, require_admin, JWT_SECRET }
