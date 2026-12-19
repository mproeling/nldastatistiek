const express = require('express')
const { pool } = require('../db')
const { require_auth } = require('../middleware/auth')
const { level_from_xp, build_xp_level_table } = require('../xp')

const router = express.Router()

router.use(require_auth)

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** GET /xp-levels — tabel XP-drempels per niveau (zelfde bron als level_from_xp). */
router.get('/xp-levels', (_req, res) => {
  try {
    res.json({ xp_level_table: build_xp_level_table() })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

function clamp_score(s) {
  return Math.min(100, Math.max(0, Math.round(Number(s))))
}

// Returns all progress: built-in modules (numeric id) and custom modules (uuid).
router.get('/', async (req, res) => {
  try {
    const { rows: builtin } = await pool.query(
      `SELECT module_id::text AS module_key, score, completed, xp_pending_claim
       FROM user_progress WHERE user_id = $1`,
      [req.user.id]
    )
    const { rows: custom } = await pool.query(
      `SELECT module_id::text AS module_key, score, completed, xp_pending_claim
       FROM user_progress_custom WHERE user_id = $1`,
      [req.user.id]
    )
    res.json([...builtin, ...custom])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

/**
 * POST /:module_key/claim-xp — schrijft xp_pending_claim bij op users.xp_total.
 * (Ook beheerders: handig om te testen; ranglijst toont alleen studenten.)
 */
router.post('/:module_key/claim-xp', async (req, res) => {
  const key = req.params.module_key

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { rows: ur } = await client.query(
      `SELECT role, xp_total FROM users WHERE id = $1 FOR UPDATE`,
      [req.user.id]
    )
    if (!ur.length) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Gebruiker niet gevonden' })
    }

    let pending = 0
    let out_row

    if (/^\d+$/.test(key)) {
      const module_id = Number(key)
      const { rows: pr } = await client.query(
        `SELECT xp_pending_claim FROM user_progress WHERE user_id = $1 AND module_id = $2 FOR UPDATE`,
        [req.user.id, module_id]
      )
      if (!pr.length) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'Geen voortgang voor deze module' })
      }
      pending = Math.max(0, Number(pr[0].xp_pending_claim) || 0)
      if (pending <= 0) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'Geen XP om te claimen' })
      }
      const { rows } = await client.query(
        `UPDATE user_progress
         SET xp_pending_claim = 0, updated_at = NOW()
         WHERE user_id = $1 AND module_id = $2
         RETURNING module_id::text AS module_key, score, completed, xp_pending_claim`,
        [req.user.id, module_id]
      )
      out_row = rows[0]
    } else if (!UUID_RE.test(key)) {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Ongeldige module' })
    } else {
      const { rows: can } = await client.query(
        `SELECT 1 FROM user_modules um
         JOIN users owner ON owner.id = um.user_id
         WHERE um.id = $1::uuid AND (owner.role = 'admin' OR um.user_id = $2)`,
        [key, req.user.id]
      )
      if (!can.length) {
        await client.query('ROLLBACK')
        return res.status(404).json({ error: 'Module niet gevonden' })
      }
      const { rows: pr } = await client.query(
        `SELECT xp_pending_claim FROM user_progress_custom WHERE user_id = $1 AND module_id = $2::uuid FOR UPDATE`,
        [req.user.id, key]
      )
      if (!pr.length) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'Geen voortgang voor deze module' })
      }
      pending = Math.max(0, Number(pr[0].xp_pending_claim) || 0)
      if (pending <= 0) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'Geen XP om te claimen' })
      }
      const { rows } = await client.query(
        `UPDATE user_progress_custom
         SET xp_pending_claim = 0, updated_at = NOW()
         WHERE user_id = $1 AND module_id = $2::uuid
         RETURNING module_id::text AS module_key, score, completed, xp_pending_claim`,
        [req.user.id, key]
      )
      out_row = rows[0]
    }

    const new_xp = Math.max(0, Number(ur[0].xp_total) || 0) + pending
    const new_lv = level_from_xp(new_xp)
    await client.query(`UPDATE users SET xp_total = $1, level = $2 WHERE id = $3`, [
      new_xp,
      new_lv,
      req.user.id,
    ])

    await client.query('COMMIT')
    res.json({
      ...out_row,
      xp_claimed: pending,
      xp_total: new_xp,
      level: new_lv,
    })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    res.status(500).json({ error: err.message })
  } finally {
    client.release()
  }
})

// Score-update: stijging in score (0–100) → bij xp_pending_claim (alle rollen; ranglijst filtert op student).
router.put('/:module_key', async (req, res) => {
  const { score } = req.body
  const key = req.params.module_key

  if (typeof score !== 'number' || score < 0 || score > 100) {
    return res.status(400).json({ error: 'Score moet een getal zijn tussen 0 en 100' })
  }

  const new_score = clamp_score(score)
  const completed = new_score >= 60

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { rows: ur } = await client.query(
      `SELECT role, xp_total FROM users WHERE id = $1 FOR UPDATE`,
      [req.user.id]
    )
    if (!ur.length) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Gebruiker niet gevonden' })
    }

    let prev_score = 0
    let out_row

    if (/^\d+$/.test(key)) {
      const module_id = Number(key)
      const { rows: pr } = await client.query(
        `SELECT score FROM user_progress WHERE user_id = $1 AND module_id = $2 FOR UPDATE`,
        [req.user.id, module_id]
      )
      prev_score = pr[0] != null ? clamp_score(pr[0].score) : 0

      const delta = Math.max(0, new_score - prev_score)

      const { rows } = await client.query(
        `INSERT INTO user_progress (user_id, module_id, score, completed, xp_pending_claim, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (user_id, module_id) DO UPDATE
           SET score              = EXCLUDED.score,
               completed          = EXCLUDED.completed,
               xp_pending_claim   = user_progress.xp_pending_claim + EXCLUDED.xp_pending_claim,
               updated_at         = NOW()
         RETURNING module_id::text AS module_key, score, completed, xp_pending_claim`,
        [req.user.id, module_id, new_score, completed, delta]
      )
      out_row = rows[0]
    } else if (!UUID_RE.test(key)) {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Ongeldige module' })
    } else {
      const { rows: can } = await client.query(
        `SELECT 1 FROM user_modules um
         JOIN users owner ON owner.id = um.user_id
         WHERE um.id = $1::uuid AND (owner.role = 'admin' OR um.user_id = $2)`,
        [key, req.user.id]
      )
      if (!can.length) {
        await client.query('ROLLBACK')
        return res.status(404).json({ error: 'Module niet gevonden' })
      }

      const { rows: pr } = await client.query(
        `SELECT score FROM user_progress_custom WHERE user_id = $1 AND module_id = $2::uuid FOR UPDATE`,
        [req.user.id, key]
      )
      prev_score = pr[0] != null ? clamp_score(pr[0].score) : 0

      const delta = Math.max(0, new_score - prev_score)

      const { rows } = await client.query(
        `INSERT INTO user_progress_custom (user_id, module_id, score, completed, xp_pending_claim, updated_at)
         VALUES ($1, $2::uuid, $3, $4, $5, NOW())
         ON CONFLICT (user_id, module_id) DO UPDATE
           SET score              = EXCLUDED.score,
               completed          = EXCLUDED.completed,
               xp_pending_claim   = user_progress_custom.xp_pending_claim + EXCLUDED.xp_pending_claim,
               updated_at         = NOW()
         RETURNING module_id::text AS module_key, score, completed, xp_pending_claim`,
        [req.user.id, key, new_score, completed, delta]
      )
      out_row = rows[0]
    }

    const xp_gained = Math.max(0, new_score - prev_score)

    await client.query('COMMIT')
    res.json({
      ...out_row,
      xp_gained,
    })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    res.status(500).json({ error: err.message })
  } finally {
    client.release()
  }
})

module.exports = router
