const express = require('express')
const { pool } = require('../db')
const { require_auth } = require('../middleware/auth')

const router = express.Router()

// GET /api/quiz-summaries/:attemptId — returns AI summary for a specific quiz attempt (owner or admin)
router.get('/:attemptId', require_auth, async (req, res) => {
  const aid = Number(req.params.attemptId)
  if (!Number.isFinite(aid)) {
    return res.status(400).json({ error: 'Ongeldig attempt_id' })
  }

  try {
    const { rows: attempts } = await pool.query(
      `SELECT user_id FROM user_quiz_attempts WHERE id = $1`,
      [aid]
    )
    if (!attempts.length) {
      return res.status(404).json({ error: 'Poging niet gevonden' })
    }
    const isOwnerOrAdmin =
      req.user.role === 'admin' || Number(attempts[0].user_id) === Number(req.user.id)
    if (!isOwnerOrAdmin) {
      return res.status(403).json({ error: 'Geen toegang' })
    }

    const { rows } = await pool.query(
      `SELECT summary, suggested_next, model, created_at
       FROM quiz_attempt_summaries
       WHERE attempt_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [aid]
    )
    if (!rows.length) {
      return res.json({ summary: null, suggested_next: null })
    }
    res.json(rows[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/quiz-summaries — n8n (or internal) writes AI summary back. Requires secret or auth.
// Expected body: { attempt_id: number, summary: string, suggested_next?: string, model?: string }
router.post('/', async (req, res) => {
  const { attempt_id, summary, suggested_next, model } = req.body

  if (!Number.isFinite(Number(attempt_id))) {
    return res.status(400).json({ error: 'attempt_id is verplicht' })
  }
  if (typeof summary !== 'string' || !summary.trim()) {
    return res.status(400).json({ error: 'summary is verplicht' })
  }

  const authHeader = req.headers.authorization || ''
  const apiSecret = process.env.N8N_SUMMARY_SECRET || ''
  const isAuthorized =
    apiSecret && authHeader.startsWith('Bearer ') && authHeader.slice(7) === apiSecret

  if (!isAuthorized) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const aid = Number(attempt_id)
  const summ = summary.trim()
  const next = typeof suggested_next === 'string' ? suggested_next.trim() : null
  const mod = typeof model === 'string' ? model.trim() : null

  try {
    const { rows } = await pool.query(
      `INSERT INTO quiz_attempt_summaries (attempt_id, summary, suggested_next, model)
       VALUES ($1, $2, $3, $4)
       RETURNING id, attempt_id, summary, suggested_next, model, created_at`,
      [aid, summ, next, mod]
    )
    res.json(rows[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
