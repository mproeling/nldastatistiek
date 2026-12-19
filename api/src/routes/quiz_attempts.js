const express = require('express')
const { pool } = require('../db')
const { require_auth } = require('../middleware/auth')

const router = express.Router()
router.use(require_auth)

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const N8N_SUMMARY_WEBHOOK =
  process.env.N8N_SUMMARY_WEBHOOK ||
  'http://n8n:5678/webhook/quiz-summary'

async function sendSummaryWebhook(payload) {
  console.log('Sending summary webhook to:', N8N_SUMMARY_WEBHOOK)
  console.log('Payload:', JSON.stringify(payload, null, 2))
  try {
    const res = await fetch(N8N_SUMMARY_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    console.log('Webhook response status:', res.status)
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      console.error('summary webhook error:', res.status, text)
    } else {
      console.log('Webhook sent successfully')
    }
  } catch (err) {
    console.error('summary webhook failed:', err.message)
  }
}

router.post('/', async (req, res) => {
  const { module_id, quiz_title, score, detail } = req.body

  if (module_id == null || typeof module_id !== 'string' || !module_id.trim()) {
    return res.status(400).json({ error: 'module_id is verplicht' })
  }
  const key = String(module_id).trim()

  if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100) {
    return res.status(400).json({ error: 'Score moet tussen 0 en 100 zijn' })
  }

  let can = false
  if (/^\d+$/.test(key)) {
    can = true
  } else if (UUID_RE.test(key)) {
    const { rows } = await pool.query(
      `SELECT 1 FROM user_modules um
       JOIN users owner ON owner.id = um.user_id
       WHERE um.id = $1::uuid AND (owner.role = 'admin' OR um.user_id = $2)`,
      [key, req.user.id]
    )
    can = rows.length > 0
  }

  if (!can) {
    return res.status(404).json({ error: 'Module niet gevonden' })
  }

  const title = typeof quiz_title === 'string' ? quiz_title : ''
  const detail_json = Array.isArray(detail) ? detail : []

  try {
    const { rows } = await pool.query(
      `INSERT INTO user_quiz_attempts (user_id, module_id, quiz_title, score, detail)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING id, user_id, module_id, quiz_title, score, detail, created_at`,
      [req.user.id, key, title, Math.round(score), JSON.stringify(detail_json)]
    )
    const saved = rows[0]

    void sendSummaryWebhook({
      attempt_id: saved.id,
      user_id: saved.user_id,
      module_id: saved.module_id,
      quiz_title: saved.quiz_title,
      score: saved.score,
      detail: saved.detail,
      created_at: saved.created_at,
    })

    res.json(saved)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
