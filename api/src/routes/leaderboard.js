const express = require('express')
const { pool } = require('../db')
const { require_auth } = require('../middleware/auth')

const router = express.Router()
router.use(require_auth)

/** GET / — topstudenten: niveau ↓, XP ↓, id ↑ (stabiele ties). Max 100. */
router.get('/', async (req, res) => {
  const my_id = Number(req.user.id)
  const TOP = 100

  try {
    const [top_q, me_q] = await Promise.all([
      pool.query(
        `SELECT id, name, level, xp_total
         FROM users
         WHERE role = 'student'
         ORDER BY level DESC, xp_total DESC, id ASC
         LIMIT $1`,
        [TOP]
      ),
      pool.query(`SELECT id, name, role, level, xp_total FROM users WHERE id = $1`, [
        my_id,
      ]),
    ])

    const top_rows = top_q.rows
    const me = me_q.rows[0]

    const entries = top_rows.map((row, idx) => ({
      position: idx + 1,
      user_id: row.id,
      name: row.name,
      level: row.level,
      xp_total: row.xp_total,
    }))

    const in_top_list = !!(me && top_rows.some((r) => r.id === my_id))

    const { rows: count_rows } = await pool.query(
      `SELECT COUNT(*)::bigint AS count FROM users WHERE role = 'student'`
    )
    const total_students = Number(count_rows[0]?.count ?? 0)

    let viewer = null
    if (me) {
      if (me.role !== 'student') {
        viewer = {
          user_id: me.id,
          is_admin: true,
          in_top_list: false,
          total_students,
        }
      } else {
        const lvl = me.level ?? 1
        const xp = me.xp_total ?? 0
        const { rows: cnt_rows } = await pool.query(
          `SELECT COUNT(*)::int AS c
           FROM users u
           WHERE u.role = 'student'
             AND (
               u.level > $1
               OR (u.level = $1 AND u.xp_total > $2)
               OR (u.level = $1 AND u.xp_total = $2 AND u.id < $3)
             )`,
          [lvl, xp, my_id]
        )
        const ahead = cnt_rows[0]?.c ?? 0
        viewer = {
          user_id: me.id,
          position: ahead + 1,
          in_top_list,
          total_students,
        }
      }
    }

    res.json({ entries, viewer })
  } catch (err) {
    console.error('leaderboard:', err)
    res.status(500).json({ error: err.message || 'Ranglijst laden mislukt' })
  }
})

module.exports = router
