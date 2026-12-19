const express = require('express')
const { pool } = require('../db')
const { require_auth } = require('../middleware/auth')

const router = express.Router()
router.use(require_auth)

/** Meldingenlijst; `?limit=` (1–200, default 40). Ongelezen-teller is altijd totaal in de database. */
router.get('/', async (req, res) => {
  const uid = Number(req.user.id)
  const raw_lim = Number(req.query.limit)
  const limit = Number.isFinite(raw_lim)
    ? Math.min(200, Math.max(1, Math.floor(raw_lim)))
    : 40

  try {
    const { rows: count_rows } = await pool.query(
      `SELECT COUNT(*)::int AS n
       FROM user_notifications
       WHERE user_id = $1 AND seen_at IS NULL`,
      [uid]
    )
    const unread_count = Number(count_rows[0]?.n) || 0

    const { rows } = await pool.query(
      `SELECT id, kind, payload, seen_at, created_at
       FROM user_notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [uid, limit]
    )
    res.json({ notifications: rows, unread_count })
  } catch (err) {
    console.error('notifications get:', err)
    res.status(500).json({ error: err.message })
  }
})

router.patch('/:id/read', async (req, res) => {
  const uid = Number(req.user.id)
  const nid = Number(req.params.id)
  if (!Number.isFinite(nid)) {
    return res.status(400).json({ error: 'Ongeldige melding' })
  }

  try {
    const { rows } = await pool.query(
      `UPDATE user_notifications
       SET seen_at = NOW()
       WHERE id = $1 AND user_id = $2 AND seen_at IS NULL
       RETURNING id`,
      [nid, uid]
    )
    if (!rows.length) {
      return res.status(404).json({ error: 'Melding niet gevonden of al gelezen' })
    }
    res.json({ ok: true })
  } catch (err) {
    console.error('notifications read:', err)
    res.status(500).json({ error: err.message })
  }
})

router.post('/mark-all-read', async (req, res) => {
  const uid = Number(req.user.id)
  try {
    await pool.query(
      `UPDATE user_notifications SET seen_at = NOW()
       WHERE user_id = $1 AND seen_at IS NULL`,
      [uid]
    )
    res.json({ ok: true })
  } catch (err) {
    console.error('notifications mark all:', err)
    res.status(500).json({ error: err.message })
  }
})

async function delete_all_notifications_for_user(req, res) {
  const uid = Number(req.user.id)
  try {
    const { rowCount } = await pool.query(
      `DELETE FROM user_notifications WHERE user_id = $1`,
      [uid]
    )
    res.json({ ok: true, deleted: rowCount ?? 0 })
  } catch (err) {
    console.error('notifications delete all:', err)
    res.status(500).json({ error: err.message })
  }
}

/** Zelfde als DELETE /all; POST voorkomt problemen met proxies/oude deployments. */
router.post('/delete-all', delete_all_notifications_for_user)

/** Verwijdert alle database-meldingen van deze gebruiker. */
router.delete('/all', delete_all_notifications_for_user)

/** Verwijdert één melding als die van deze gebruiker is. */
router.delete('/:id', async (req, res) => {
  const uid = Number(req.user.id)
  const nid = Number(req.params.id)
  if (!Number.isFinite(nid)) {
    return res.status(400).json({ error: 'Ongeldige melding' })
  }

  try {
    const { rows } = await pool.query(
      `DELETE FROM user_notifications
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [nid, uid]
    )
    if (!rows.length) {
      return res.status(404).json({ error: 'Melding niet gevonden' })
    }
    res.json({ ok: true })
  } catch (err) {
    console.error('notifications delete:', err)
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
