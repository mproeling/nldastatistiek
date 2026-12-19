const express = require('express')
const { require_auth } = require('../middleware/auth')
const { persistStudentAtonExchange } = require('../chatPersist')

const router = express.Router()
router.use(require_auth)

const N8N_CHAT_WEBHOOK =
  process.env.N8N_CHAT_WEBHOOK ||
  'http://n8n:5678/webhook/1caa38f5-3940-423e-bf25-e58e5fc8c185/chat'

// POST /api/chat — forwards body to n8n (server-side; browser calls same origin only).
router.post('/', async (req, res) => {
  try {
    const upstream = await fetch(N8N_CHAT_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body ?? {}),
    })

    const text = await upstream.text()
    let data
    try {
      data = text ? JSON.parse(text) : {}
    } catch {
      return res.status(upstream.ok ? 200 : 502).json({
        output: text || 'Ongeldig antwoord van AI-service.',
      })
    }

    const ok = upstream.ok && upstream.status >= 200 && upstream.status < 300
    void persistStudentAtonExchange(req.user, req.body ?? {}, data, ok)

    res.status(upstream.ok ? 200 : upstream.status).json(data)
  } catch (err) {
    console.error('chat proxy error:', err)
    res.status(502).json({ error: 'AI-service niet bereikbaar' })
  }
})

module.exports = router
