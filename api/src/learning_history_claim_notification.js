const { xp_for_learning_history_entry } = require('./xp')

const LH_XP_PENDING_KEY = '_dsce_xp_pending_claim'
const LH_XP_CLAIMED_KEY = '_dsce_xp_claimed'
/** Zelfde `kind` als DB-check + frontend label-routing */
const LH_UNCLAIMED_NOTIF_KIND = 'learning_history_unclaimed'

/** Zelfde logica als `xp_claim_amount_for_learning_history_entry` in de SPA. */
function lh_claim_units (entry) {
  if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
    if (entry[LH_XP_CLAIMED_KEY] === true) return 0
  }

  let pending_raw = 0
  if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
    pending_raw = Math.max(0, Math.floor(Number(entry[LH_XP_PENDING_KEY])) || 0)
  }
  if (pending_raw > 0) return pending_raw

  return xp_for_learning_history_entry(entry)
}

function lh_summarize_claimable (learning_history) {
  const arr = Array.isArray(learning_history) ? learning_history : []
  let entries = 0
  let xp_sum = 0
  for (const e of arr) {
    const u = lh_claim_units(e)
    if (u > 0) {
      entries += 1
      xp_sum += u
    }
  }
  return { entries, xp_sum }
}

/**
 * Houd één systeemmelding bij: aanmaken alleen als de gebruiker die nog niet had
 * voor dit `kind`, en alle verwijderd zodra er niets meer te claimen valt
 * (zodat bij nieuwe openstaande leerpunten een nieuwe kan komen).
 */
async function sync_learning_history_claim_notification (pool, user_id, role, learning_history) {
  if (!role || String(role).toLowerCase() !== 'student') return

  const { entries, xp_sum } = lh_summarize_claimable(learning_history)

  const uid = Math.floor(Number(user_id))
  if (!Number.isFinite(uid)) return

  if (entries === 0) {
    await pool.query(`DELETE FROM user_notifications WHERE user_id = $1 AND kind = $2`, [
      uid,
      LH_UNCLAIMED_NOTIF_KIND,
    ])
    return
  }

  const { rows } = await pool.query(
    `SELECT id FROM user_notifications WHERE user_id = $1 AND kind = $2 LIMIT 1`,
    [uid, LH_UNCLAIMED_NOTIF_KIND]
  )

  if (rows.length > 0) return

  await pool.query(`INSERT INTO user_notifications (user_id, kind, payload) VALUES ($1, $2, $3::jsonb)`, [
    uid,
    LH_UNCLAIMED_NOTIF_KIND,
    JSON.stringify({ entries, xp_sum }),
  ])
}

module.exports = {
  sync_learning_history_claim_notification,
}
