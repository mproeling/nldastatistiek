const express = require('express')
const { pool } = require('../db')
const { require_auth, require_admin } = require('../middleware/auth')

const router = express.Router()
router.use(require_auth, require_admin)

// Lijst alle student-accounts (geen wachtwoorden).
router.get('/students', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, email, name, role, learning_style, explanation_mode, study_time_per_day,
              difficult_topics, onboarded, created_at, level, xp_total
       FROM users
       WHERE role = 'student'
       ORDER BY name ASC`
    )
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Profiel, voortgang, leergeschiedenis en opgeslagen oefentoets-pogingen voor één student.
router.get('/students/:id', async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isFinite(id)) {
    return res.status(400).json({ error: 'Ongeldig id' })
  }

  try {
    const { rows: urows } = await pool.query(
      `SELECT id, email, name, role, learning_style, explanation_mode, study_time_per_day,
              difficult_topics, learning_history, onboarded, created_at, level, xp_total
       FROM users
       WHERE id = $1 AND role = 'student'`,
      [id]
    )
    if (!urows.length) {
      return res.status(404).json({ error: 'Student niet gevonden' })
    }
    const user = urows[0]

    const { rows: builtin } = await pool.query(
      `SELECT module_id::text AS module_key, score, completed, updated_at
       FROM user_progress
       WHERE user_id = $1`,
      [id]
    )
    const { rows: custom } = await pool.query(
      `SELECT upc.module_id::text AS module_key, upc.score, upc.completed, upc.updated_at,
              COALESCE(um.payload->>'title', '') AS module_title
       FROM user_progress_custom upc
       LEFT JOIN user_modules um ON um.id = upc.module_id
       WHERE upc.user_id = $1`,
      [id]
    )

    const { rows: attempts } = await pool.query(
      `SELECT id, module_id, quiz_title, score, detail, created_at
       FROM user_quiz_attempts
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [id]
    )

    const { rows: chat_rows } = await pool.query(
      `SELECT session_id, tab_label, role, content, created_at
       FROM aton_chat_messages
       WHERE user_id = $1
       ORDER BY created_at ASC`,
      [id]
    )

    res.json({
      user,
      progress_builtin: builtin,
      progress_custom: custom,
      quiz_attempts: attempts,
      aton_chat_messages: chat_rows,
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

const N8N_CUSTOM_PROMPT_TIMEOUT_MS = Math.min(
  Math.max(Number(process.env.N8N_CUSTOM_PROMPT_TIMEOUT_MS) || 120000, 5000),
  300000
)

/** POST body: willekeurig JSON-object; doorgestuurd naar n8n-modular webhook (task, context, output_schema). */
router.post('/n8n-custom-prompt-test', async (req, res) => {
  const url = (process.env.N8N_CUSTOM_PROMPT_WEBHOOK || '').trim()
  if (!url) {
    return res.status(503).json({
      error:
        'N8N_CUSTOM_PROMPT_WEBHOOK ontbreekt. Zet de volledige webhook-URL in de omgeving van de API (bijv. http://n8n:5678/webhook/custom-prompt).',
    })
  }

  const payload = req.body
  if (payload == null || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).json({ error: 'Verwacht een JSON-object in de body' })
  }

  const ac = typeof AbortSignal !== 'undefined' && AbortSignal.timeout
    ? AbortSignal.timeout(N8N_CUSTOM_PROMPT_TIMEOUT_MS)
    : undefined

  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      ...(ac ? { signal: ac } : {}),
    })
    const text = await r.text()
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = { _non_json_response: true, status: r.status, raw: text.slice(0, 50000) }
    }
    return res.status(r.status).json(parsed)
  } catch (err) {
    const msg = err && err.name === 'TimeoutError' ? 'n8n-webhook time-out' : err.message
    console.error('admin n8n-custom-prompt-test:', err)
    return res.status(502).json({ error: msg || 'n8n-webhook onbereikbaar' })
  }
})

module.exports = router
