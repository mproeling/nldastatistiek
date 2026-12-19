const express = require('express')
const argon2 = require('argon2')
const jwt = require('jsonwebtoken')
const { pool } = require('../db')
const { require_auth, JWT_SECRET } = require('../middleware/auth')
const { sync_learning_history_claim_notification } = require('../learning_history_claim_notification')

const router = express.Router()

// Strips the password_hash before returning a user object to the client.
function safe_user(row) {
  const { password_hash, ...user } = row
  return user
}

function sign_token(user_id, role) {
  return jwt.sign({ id: user_id, role: role || 'student' }, JWT_SECRET, { expiresIn: '7d' })
}

// Creates a new account. Returns a JWT and the user profile on success.
router.post('/register', async (req, res) => {
  const { email, password, name } = req.body

  if (!email || !password || !name) {
    return res.status(400).json({ error: 'E-mail, naam en wachtwoord zijn verplicht' })
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Ongeldig e-mailadres' })
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Wachtwoord moet minimaal 8 tekens zijn' })
  }

  try {
    const password_hash = await argon2.hash(password, { type: argon2.argon2id })

    const { rows: count_rows } = await pool.query(`SELECT COUNT(*)::int AS n FROM users`)
    const is_first_user = count_rows[0].n === 0
    const role = is_first_user ? 'admin' : 'student'

    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [email.toLowerCase(), password_hash, name.trim(), role]
    )

    res.status(201).json({
      token: sign_token(rows[0].id, rows[0].role),
      user: safe_user(rows[0]),
    })
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Er bestaat al een account met dit e-mailadres' })
    }
    res.status(500).json({ error: err.message })
  }
})

// Verifies credentials and returns a JWT and the user profile on success.
router.post('/login', async (req, res) => {
  const { email, password } = req.body

  if (!email || !password) {
    return res.status(400).json({ error: 'E-mail en wachtwoord zijn verplicht' })
  }

  try {
    const { rows } = await pool.query(
      `SELECT * FROM users WHERE email = $1`,
      [email.toLowerCase()]
    )

    // Use a constant-time check to avoid leaking whether the email exists
    const dummy_hash = '$argon2id$v=19$m=65536,t=3,p=4$dummy'
    const valid = rows.length > 0
      ? await argon2.verify(rows[0].password_hash, password)
      : await argon2.verify(dummy_hash, password).catch(() => false)

    if (!valid) {
      return res.status(401).json({ error: 'Onjuist e-mailadres of wachtwoord' })
    }

    res.json({ token: sign_token(rows[0].id, rows[0].role), user: safe_user(rows[0]) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Returns the current user's profile. Requires a valid JWT.
router.get('/me', require_auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM users WHERE id = $1`,
      [req.user.id]
    )
    if (rows.length === 0) return res.status(404).json({ error: 'Gebruiker niet gevonden' })
    const row = rows[0]
    try {
      await sync_learning_history_claim_notification(pool, row.id, row.role, row.learning_history)
    } catch (e) {
      console.error('sync learning-history melding:', e && e.message)
    }
    res.json(safe_user(row))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Updates the user's profile and onboarding data. Requires a valid JWT.
router.put('/profile', require_auth, async (req, res) => {
  const {
    name,
    learning_style,
    explanation_mode,
    study_time_per_day,
    difficult_topics,
    learning_history,
    onboarded,
  } = req.body

  try {
    const { rows } = await pool.query(
      `UPDATE users SET
        name               = COALESCE($1, name),
        learning_style     = COALESCE($2, learning_style),
        explanation_mode   = COALESCE($3, explanation_mode),
        study_time_per_day = COALESCE($4, study_time_per_day),
        difficult_topics   = COALESCE($5, difficult_topics),
        learning_history   = COALESCE($6, learning_history),
        onboarded          = COALESCE($7, onboarded)
       WHERE id = $8
       RETURNING *`,
      [
        name,
        learning_style,
        explanation_mode,
        study_time_per_day,
        difficult_topics ? JSON.stringify(difficult_topics) : null,
        learning_history !== undefined && learning_history !== null
          ? JSON.stringify(learning_history)
          : null,
        onboarded,
        req.user.id,
      ]
    )
    const updated = rows[0]
    try {
      await sync_learning_history_claim_notification(pool, updated.id, updated.role, updated.learning_history)
    } catch (e) {
      console.error('sync learning-history melding:', e && e.message)
    }
    res.json(safe_user(updated))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Eigen chatgeschiedenis met Aton (alleen voor de ingelogde gebruiker)
router.get('/chat-history', require_auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT session_id, tab_label, role, content, created_at
       FROM aton_chat_messages
       WHERE user_id = $1
       ORDER BY created_at ASC`,
      [req.user.id]
    )
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
