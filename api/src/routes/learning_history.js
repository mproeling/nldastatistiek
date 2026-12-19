const express = require('express')
const { pool } = require('../db')
const { require_auth, require_admin } = require('../middleware/auth')
const { level_from_xp, xp_for_learning_history_entry } = require('../xp')

const router = express.Router()
router.use(require_auth)

const BAD_STRING = '[object Object]'
/** Interne sleutel: XP voor dit item is toegekend maar pas na claim op totaal. */
const LH_XP_PENDING_KEY = '_dsce_xp_pending_claim'
const LH_XP_CLAIMED_KEY = '_dsce_xp_claimed'
const LH_XP_CLAIMED_AT_KEY = '_dsce_xp_claimed_at'

/**
 * Verwijdert `_dsce_*` sleutels die clients niet zelf mogen zetten (voorkomt neppe "geclaimed").
 * @param {string | object} value
 */
function strip_client_dsce_meta(value) {
  if (typeof value === 'string') return value
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  const out = {}
  for (const [k, v] of Object.entries(value)) {
    if (k.startsWith('_dsce_')) continue
    out[k] = v
  }
  return out
}

/**
 * @param {string | object} normalized
 * @param {number} xp_amount
 */
function wrap_entry_with_pending_xp(normalized, xp_amount) {
  const n = Math.max(0, Math.floor(Number(xp_amount)) || 0)
  if (n <= 0) return normalized
  if (typeof normalized === 'string') {
    return { entry: normalized, [LH_XP_PENDING_KEY]: n }
  }
  if (normalized && typeof normalized === 'object' && !Array.isArray(normalized)) {
    return { ...normalized, [LH_XP_PENDING_KEY]: n }
  }
  return normalized
}

/**
 * Pending: verwijdert `_dsce_xp_pending_claim` en zet claimed + tijdstip.
 * Anders: platte kopie zoals Postgres die terugstuurt (string/object).
 */
function attach_learning_history_claimed_meta(raw_entry) {
  const claimed_at = new Date().toISOString()

  if (typeof raw_entry === 'string') {
    return {
      entry: raw_entry,
      [LH_XP_CLAIMED_KEY]: true,
      [LH_XP_CLAIMED_AT_KEY]: claimed_at,
    }
  }

  if (raw_entry && typeof raw_entry === 'object' && !Array.isArray(raw_entry)) {
    const { [LH_XP_PENDING_KEY]: _omit_p, ...rest } = raw_entry
    return {
      ...rest,
      [LH_XP_CLAIMED_KEY]: true,
      [LH_XP_CLAIMED_AT_KEY]: claimed_at,
    }
  }

  return raw_entry
}

/**
 * Pending: bijschrijving = pending-bedrag (append zette nog niets op totaal).
 * Zonder pending: bijschrijving = `xp_for_learning_history_entry` (legacy-/oude blobs). Let op mogelijke dubbeltelling als die XP eerder bij append al op het totaal stond.
 * @returns {{ cleaned: unknown, xp_credit_to_profile: number } | { error: string }}
 */
function resolve_learning_history_claim(entry) {
  if (entry === null || entry === undefined) {
    return { error: 'Geen leerpunt' }
  }

  const pending_raw =
    entry && typeof entry === 'object' && !Array.isArray(entry)
      ? Math.max(0, Math.floor(Number(entry[LH_XP_PENDING_KEY])) || 0)
      : 0

  const already_claimed_now =
    entry &&
    typeof entry === 'object' &&
    !Array.isArray(entry) &&
    entry[LH_XP_CLAIMED_KEY] === true &&
    pending_raw <= 0

  if (already_claimed_now) {
    return { error: 'Leerpunt-XP al geclaimd' }
  }

  if (pending_raw > 0) {
    const { [LH_XP_PENDING_KEY]: _omit_pending, ...rest } = entry
    const merged = {
      ...rest,
      [LH_XP_CLAIMED_KEY]: true,
      [LH_XP_CLAIMED_AT_KEY]: new Date().toISOString(),
    }
    return {
      cleaned: merged,
      xp_credit_to_profile: pending_raw,
    }
  }

  const legacy_calc = xp_for_learning_history_entry(entry)
  if (legacy_calc > 0) {
    const cleaned = attach_learning_history_claimed_meta(entry)
    return {
      cleaned,
      xp_credit_to_profile: legacy_calc,
    }
  }

  return { error: 'Geen XP om te claimen voor dit item' }
}

/**
 * Voorkomt opslag van JS-stringificatie-fouten (zoals in n8n bij `"{{ $json.entry }}"`).
 * @returns {{ ok: true, value: string | object } | { ok: false, error: string }}
 */
function normalize_learning_entry(entry) {
  if (entry === undefined || entry === null) {
    return { ok: false, error: 'entry is verplicht' }
  }

  if (Array.isArray(entry)) {
    return { ok: false, error: 'entry mag geen array zijn' }
  }

  if (typeof entry === 'string') {
    const t = entry.trim()
    if (!t) {
      return { ok: false, error: 'entry mag niet leeg zijn' }
    }
    if (t === BAD_STRING) {
      return {
        ok: false,
        error:
          'Ongeldige entry: "[object Object]" — in n8n geen aanhalingstekens rond een object-expression; gebruik JSON-body met entry als object of JSON.stringify.',
      }
    }
    if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
      try {
        const parsed = JSON.parse(t)
        if (Array.isArray(parsed)) {
          return { ok: false, error: 'entry mag geen array zijn' }
        }
        if (typeof parsed === 'object' && parsed !== null) {
          const sanitized = strip_client_dsce_meta(parsed)
          if (
            typeof sanitized === 'object' &&
            !Array.isArray(sanitized) &&
            Object.keys(sanitized).length === 0
          ) {
            return { ok: false, error: 'entry-object mag niet leeg zijn' }
          }
          return { ok: true, value: sanitized }
        }
      } catch {
        /* gewone tekst die toevallig op JSON lijkt */
      }
    }
    return { ok: true, value: t }
  }

  if (typeof entry === 'object') {
    if (Object.keys(entry).length === 0) {
      return { ok: false, error: 'entry-object mag niet leeg zijn' }
    }
    const sanitized = strip_client_dsce_meta(entry)
    if (typeof sanitized === 'object' && !Array.isArray(sanitized) && Object.keys(sanitized).length === 0) {
      return { ok: false, error: 'entry-object mag niet leeg zijn' }
    }
    return { ok: true, value: sanitized }
  }

  return { ok: false, error: 'entry moet een string of plat object zijn' }
}

// POST /api/auth/learning-history/append — body: { entry: string | object }
router.post('/append', async (req, res) => {
  const normalized_result = normalize_learning_entry(req.body.entry)
  if (!normalized_result.ok) {
    return res.status(400).json({ error: normalized_result.error })
  }
  const normalized = normalized_result.value

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      'SELECT learning_history, role, xp_total FROM users WHERE id = $1 FOR UPDATE',
      [req.user.id]
    )
    if (rows.length === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Gebruiker niet gevonden' })
    }

    let arr = rows[0].learning_history
    if (!Array.isArray(arr)) arr = []

    const xp_gain_raw = xp_for_learning_history_entry(normalized)
    const xp_gained = rows[0].role === 'student' ? xp_gain_raw : 0
    const to_store =
      xp_gained > 0 ? wrap_entry_with_pending_xp(normalized, xp_gained) : normalized

    arr.push(to_store)

    const xp_total_out = Math.max(0, Number(rows[0].xp_total) || 0)
    const level_out = level_from_xp(xp_total_out)

    await client.query('UPDATE users SET learning_history = $1::jsonb WHERE id = $2', [
      JSON.stringify(arr),
      req.user.id,
    ])
    await client.query('COMMIT')
    res.json({
      learning_history: arr,
      xp_gained,
      xp_total: xp_total_out,
      level: level_out,
    })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    res.status(500).json({ error: err.message })
  } finally {
    client.release()
  }
})

// POST /api/auth/learning-history/:index/claim-xp — student claimt openstaande XP op één item (0-based index)
router.post('/:index/claim-xp', async (req, res) => {
  const idx = parseInt(req.params.index, 10)
  if (Number.isNaN(idx) || idx < 0) {
    return res.status(400).json({ error: 'Ongeldige index' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      'SELECT learning_history, role, xp_total FROM users WHERE id = $1 FOR UPDATE',
      [req.user.id]
    )
    if (rows.length === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Gebruiker niet gevonden' })
    }

    if (rows[0].role !== 'student') {
      await client.query('ROLLBACK')
      return res.status(403).json({ error: 'Alleen studenten kunnen leergeschiedenis-XP claimen' })
    }

    let arr = rows[0].learning_history
    if (!Array.isArray(arr)) arr = []

    if (idx >= arr.length) {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Index buiten bereik' })
    }

    const result = resolve_learning_history_claim(arr[idx])
    if (result.error) {
      await client.query('ROLLBACK')
      const code = result.error.includes('al geclaimd') ? 409 : 400
      return res.status(code).json({ error: result.error })
    }

    const { cleaned, xp_credit_to_profile } = result

    arr = [...arr]
    arr[idx] = cleaned

    let xp_total_out = Math.max(0, Number(rows[0].xp_total) || 0)
    xp_total_out += Math.max(0, Math.floor(Number(xp_credit_to_profile)) || 0)
    const level_out = level_from_xp(xp_total_out)

    const amt_reported =
      xp_credit_to_profile > 0
        ? xp_credit_to_profile
        : xp_for_learning_history_entry(cleaned)

    await client.query(
      `UPDATE users SET learning_history = $1::jsonb, xp_total = $2, level = $3 WHERE id = $4`,
      [JSON.stringify(arr), xp_total_out, level_out, req.user.id]
    )
    await client.query('COMMIT')
    res.json({
      learning_history: arr,
      xp_claimed: amt_reported,
      xp_total: xp_total_out,
      level: level_out,
      index: idx,
    })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    res.status(500).json({ error: err.message })
  } finally {
    client.release()
  }
})

// DELETE /api/auth/learning-history/:index — alleen beheerder; één element op positie (0-based)
router.delete('/:index', require_admin, async (req, res) => {
  const idx = parseInt(req.params.index, 10)
  if (Number.isNaN(idx) || idx < 0) {
    return res.status(400).json({ error: 'Ongeldige index' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      'SELECT learning_history FROM users WHERE id = $1 FOR UPDATE',
      [req.user.id]
    )
    if (rows.length === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Gebruiker niet gevonden' })
    }

    let arr = rows[0].learning_history
    if (!Array.isArray(arr)) arr = []

    if (idx >= arr.length) {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Index buiten bereik' })
    }

    arr.splice(idx, 1)

    await client.query('UPDATE users SET learning_history = $1::jsonb WHERE id = $2', [
      JSON.stringify(arr),
      req.user.id,
    ])
    await client.query('COMMIT')
    res.json({ learning_history: arr })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    res.status(500).json({ error: err.message })
  } finally {
    client.release()
  }
})

module.exports = router
