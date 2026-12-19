const express = require('express')
const { pool } = require('../db')
const { require_auth } = require('../middleware/auth')
const { level_from_xp } = require('../xp')

const router = express.Router()
router.use(require_auth)

const PER_QUESTION_SECONDS = 120
const HARD_LIMIT_MS = 2 * 60 * 60 * 1000
const TEAM_XP_BY_RANK = { 1: 100, 2: 50, 3: 25 }
const ONE_V_ONE_WIN_XP = 100

function parse_battle_config(body) {
  const n = Math.min(50, Math.max(5, Number(body?.n_questions) || 5))
  const qt = body?.question_types
  const question_types = qt === 'mcq' || qt === 'open' || qt === 'mixed' ? qt : 'mixed'
  const topic =
    String(body?.topic || 'Statistiek en kansrekening').trim().slice(0, 200) ||
    'Statistiek en kansrekening'
  let battle_time_limit_minutes = body?.battle_time_limit_minutes
  if (battle_time_limit_minutes != null && battle_time_limit_minutes !== '') {
    battle_time_limit_minutes = Math.min(120, Math.max(5, Number(battle_time_limit_minutes)))
  } else {
    battle_time_limit_minutes = null
  }
  const difficulty = ['beginner', 'intermediate', 'advanced'].includes(body?.difficulty)
    ? body.difficulty
    : 'intermediate'
  return { n_questions: n, question_types, topic, battle_time_limit_minutes, difficulty }
}

function normalize_battle_questions(raw) {
  const arr = Array.isArray(raw) ? raw : []
  return arr.map((q, i) => {
    const qid = String(q.id || `q${i + 1}`)
    if (q.type === 'open') {
      return {
        id: qid,
        type: 'open',
        question: String(q.question || ''),
        explanation: String(q.explanation || ''),
        answerText: q.answerText != null ? String(q.answerText) : '',
        calculationText: q.calculationText != null ? String(q.calculationText) : '',
        correctAnswer: q.correctAnswer != null ? String(q.correctAnswer) : '',
        wrongExplanation: q.wrongExplanation != null ? String(q.wrongExplanation) : undefined,
      }
    }
    const options =
      Array.isArray(q.options) && q.options.length >= 2 ? q.options.map(String) : ['A', 'B', 'C', 'D']
    const correct = Math.max(0, Math.min(options.length - 1, Number(q.correct) || 0))
    return {
      id: qid,
      type: 'mcq',
      question: String(q.question || ''),
      options,
      correct,
      explanation: String(q.explanation || ''),
      wrongExplanation: q.wrongExplanation != null ? String(q.wrongExplanation) : undefined,
    }
  })
}

function open_answer_matches(expected, given) {
  const e0 = expected.trim()
  const g0 = given.trim()
  if (!e0 || !g0) return false
  const g_norm = g0.toLowerCase().replace(/\s+/g, ' ')
  const e_norm = e0.toLowerCase().replace(/\s+/g, ' ')
  if (g_norm === e_norm) return true
  const gC = g0.toLowerCase().replace(/\s/g, '')
  const eC = e0.toLowerCase().replace(/\s/g, '')
  if (/^\d+\/\d+$/.test(eC)) return gC.includes(eC)
  if (/^-?\d+[\.,]\d+$/.test(eC)) {
    const dot = eC.replace(',', '.')
    return gC.includes(dot) || gC.includes(eC)
  }
  if (/^\d+%$/.test(eC)) return gC.includes(eC) || g_norm.includes(e_norm)
  if (/^\d+$/.test(eC)) return new RegExp(`(^|\\D)${eC}(\\D|$)`).test(g_norm)
  if (e_norm.length >= 5) return g_norm.includes(e_norm)
  return g_norm.includes(e_norm)
}

function grade_answer(q, raw_answer) {
  if (q.type === 'mcq') {
    const idx = Number(raw_answer)
    return idx === Number(q.correct)
  }
  const exp = (q.correctAnswer || '').trim()
  if (!exp) return false
  const g = String(raw_answer || '').trim()
  return g.toLowerCase() === exp.toLowerCase() || open_answer_matches(exp, g)
}

function assign_team_podium_xp (list, set_xp) {
  const sorted = [...list].sort((a, b) => {
    if (b.correct_count !== a.correct_count) return b.correct_count - a.correct_count
    return a.user_id - b.user_id
  })
  let i = 0
  while (i < sorted.length) {
    const score = sorted[i].correct_count
    let j = i
    while (j < sorted.length && sorted[j].correct_count === score) j++
    const rank = i + 1
    const xp = TEAM_XP_BY_RANK[rank] ?? 0
    for (let k = i; k < j; k++) {
      set_xp(sorted[k].user_id, xp)
    }
    i = j
  }
}

/** Bepaalt per user_id de te vergeven battle-XP (nog te claimen). */
function compute_xp_pending_map (mode, players) {
  const list = players.map((p) => ({
    user_id: Number(p.user_id),
    correct_count: Number(p.correct_count) || 0,
  }))
  const pending = new Map()
  for (const p of list) pending.set(p.user_id, 0)

  if (mode === '1v1') {
    if (list.length === 2) {
      const sorted_two = [...list].sort((x, y) => {
        if (y.correct_count !== x.correct_count) return y.correct_count - x.correct_count
        return x.user_id - y.user_id
      })
      const a = sorted_two[0]
      const b = sorted_two[1]
      if (a.correct_count > b.correct_count) pending.set(a.user_id, ONE_V_ONE_WIN_XP)
      else if (b.correct_count > a.correct_count) pending.set(b.user_id, ONE_V_ONE_WIN_XP)
      return pending
    }
  }
  assign_team_podium_xp(list, (uid, xp) => pending.set(uid, xp))
  return pending
}

async function try_settle_battle_rewards (client, session_id) {
  const { rows: lock_rows } = await client.query(
    `SELECT bs.id, bi.mode
     FROM battle_sessions bs
     JOIN battle_invitations bi ON bi.id = bs.invitation_id
     WHERE bs.id = $1 AND bs.status = 'ended' AND bs.rewards_settled = FALSE
     FOR UPDATE OF bs`,
    [session_id]
  )
  if (!lock_rows.length) return

  const mode = lock_rows[0].mode
  const { rows: players } = await client.query(
    `SELECT user_id, correct_count FROM battle_player_state WHERE session_id = $1`,
    [session_id]
  )
  const pending_map = compute_xp_pending_map(mode, players)
  for (const p of players) {
    const uid = Number(p.user_id)
    const xp = pending_map.get(uid) ?? 0
    await client.query(
      `UPDATE battle_player_state SET xp_pending_claim = $1 WHERE session_id = $2 AND user_id = $3`,
      [xp, session_id, uid]
    )
  }
  await client.query(`UPDATE battle_sessions SET rewards_settled = TRUE WHERE id = $1`, [session_id])
}

function competition_rank_for_user (players, my_id) {
  const list = players.map((p) => ({
    user_id: Number(p.user_id),
    correct_count: Number(p.correct_count) || 0,
  }))

  const sorted = [...list].sort((a, b) => {
    if (b.correct_count !== a.correct_count) return b.correct_count - a.correct_count
    return a.user_id - b.user_id
  })
  let i = 0
  const my = Number(my_id)
  while (i < sorted.length) {
    const score = sorted[i].correct_count
    let j = i
    while (j < sorted.length && sorted[j].correct_count === score) j++
    const rank = i + 1
    for (let k = i; k < j; k++) {
      if (sorted[k].user_id === my) return rank
    }
    i = j
  }
  return null
}

function parse_json_array(val) {
  if (Array.isArray(val)) return val
  if (typeof val === 'string') {
    try {
      const j = JSON.parse(val)
      return Array.isArray(j) ? j : []
    } catch {
      return []
    }
  }
  return []
}

function strip_question_for_client(q) {
  if (!q) return null
  if (q.type === 'mcq') {
    return { id: q.id, type: 'mcq', question: q.question, options: q.options }
  }
  return { id: q.id, type: 'open', question: q.question }
}

async function fetch_n8n_battle_questions({ n_questions, question_types, topic, difficulty }) {
  const url = (process.env.N8N_CUSTOM_PROMPT_WEBHOOK || '').trim()
  if (!url) {
    const err = new Error('N8N_CUSTOM_PROMPT_WEBHOOK ontbreekt op de server')
    err.code = 'NO_N8N'
    throw err
  }
  const payload = {
    task: 'generate_battle_round',
    output_schema: 'battle_questions_v1',
    context: {
      language: 'nl',
      topic,
      n_questions,
      difficulty,
      question_types,
    },
  }
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  })
  const text = await r.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    const err = new Error('n8n gaf geen geldige JSON')
    err.code = 'N8N_BAD'
    throw err
  }
  if (!data.ok || !data.data || !Array.isArray(data.data.questions)) {
    const err = new Error(data.error || data.message || data.data?.error || 'n8n-generatie mislukt')
    err.code = 'N8N_FAIL'
    throw err
  }
  return data.data
}

async function load_session(client, session_id, for_update) {
  const { rows } = await client.query(
    for_update
      ? `SELECT * FROM battle_sessions WHERE id = $1 FOR UPDATE`
      : `SELECT * FROM battle_sessions WHERE id = $1`,
    [session_id]
  )
  return rows[0] ?? null
}

async function check_global_timeouts(client, sess) {
  if (!sess || sess.status !== 'active') return sess
  const now = new Date()
  if (now >= new Date(sess.hard_end_at)) {
    await client.query(
      `UPDATE battle_sessions SET status = 'ended', ended_reason = 'hard_2h' WHERE id = $1`,
      [sess.id]
    )
    sess.status = 'ended'
    sess.ended_reason = 'hard_2h'
    await try_settle_battle_rewards(client, sess.id)
    return sess
  }
  if (sess.soft_end_at && now >= new Date(sess.soft_end_at)) {
    await client.query(
      `UPDATE battle_sessions SET status = 'ended', ended_reason = 'time_limit' WHERE id = $1`,
      [sess.id]
    )
    sess.status = 'ended'
    sess.ended_reason = 'time_limit'
    await try_settle_battle_rewards(client, sess.id)
    return sess
  }
  return sess
}

async function apply_round_resolution(client, sess) {
  const idx = sess.current_index
  const questions = parse_json_array(sess.questions)
  const n = Math.min(sess.n_questions, questions.length)

  const { rows: players } = await client.query(
    `SELECT user_id, answers FROM battle_player_state WHERE session_id = $1 FOR UPDATE`,
    [sess.id]
  )

  for (const p of players) {
    let answers = parse_json_array(p.answers)
    const has = answers.some((a) => a && a.i === idx)
    if (!has) {
      answers = [...answers, { i: idx, ok: false, timed_out: true }]
      await client.query(
        `UPDATE battle_player_state SET answers = $1::jsonb WHERE session_id = $2 AND user_id = $3`,
        [JSON.stringify(answers), sess.id, p.user_id]
      )
    }
  }

  const nextIdx = idx + 1
  if (nextIdx >= n) {
    await client.query(
      `UPDATE battle_sessions SET status = 'ended', ended_reason = 'questions_done', current_index = $2 WHERE id = $1`,
      [sess.id, nextIdx]
    )
    await try_settle_battle_rewards(client, sess.id)
    return
  }

  const deadline = new Date(Date.now() + (sess.per_question_seconds || PER_QUESTION_SECONDS) * 1000)
  await client.query(
    `UPDATE battle_sessions SET current_index = $2, current_round_deadline = $3 WHERE id = $1`,
    [sess.id, nextIdx, deadline]
  )
}

async function session_tick(client, session_id) {
  let sess = await load_session(client, session_id, true)
  if (!sess) return null
  sess = await check_global_timeouts(client, sess)
  if (sess.status !== 'active') return sess

  let now = Date.now()
  let guard = 0
  while (sess && sess.status === 'active' && now >= new Date(sess.current_round_deadline).getTime()) {
    await apply_round_resolution(client, sess)
    sess = await load_session(client, session_id, true)
    if (!sess || sess.status !== 'active') break
    guard += 1
    if (guard > 64) break
    now = Date.now()
  }
  return sess
}

async function maybe_advance_all_answered(client, sess) {
  if (!sess || sess.status !== 'active') return sess
  const idx = sess.current_index
  const { rows } = await client.query(
    `SELECT answers FROM battle_player_state WHERE session_id = $1`,
    [sess.id]
  )
  if (!rows.length) return sess
  const all = rows.every((r) => {
    const answers = parse_json_array(r.answers)
    return answers.some((a) => a && a.i === idx)
  })
  if (all) await apply_round_resolution(client, sess)
  return load_session(client, sess.id, false)
}

/** Andere studenten om als tegenstander/teammate te kiezen (geen e-mail). */
router.get('/candidates', async (req, res) => {
  const my_id = Number(req.user.id)
  if (!Number.isFinite(my_id)) {
    return res.status(400).json({ error: 'Ongeldige gebruiker' })
  }

  try {
    const { rows } = await pool.query(
      `SELECT id, name, level
       FROM users
       WHERE role = 'student' AND id <> $1
       ORDER BY name ASC`,
      [my_id]
    )
    res.json(rows)
  } catch (err) {
    console.error('battle candidates:', err)
    res.status(500).json({ error: err.message })
  }
})

const STALE_INVITE_MINUTES = 30

/** Uitnodigingen zonder gestarte battle ouder dan STALE_INVITE_MINUTES worden verwijderd. */
async function delete_stale_battle_invitations(db_pool) {
  const { rowCount } = await db_pool.query(
    `DELETE FROM battle_invitations bi
     WHERE bi.created_at < NOW() - ($1::int * INTERVAL '1 minute')
     AND NOT EXISTS (SELECT 1 FROM battle_sessions bs WHERE bs.invitation_id = bi.id)`,
    [STALE_INVITE_MINUTES]
  )
  if (rowCount > 0) {
    console.log(`battle invitations: ${rowCount} verlopen verwijderd (>${STALE_INVITE_MINUTES} min, geen sessie)`)
  }
}

function schedule_stale_battle_invitation_cleanup(db_pool) {
  void delete_stale_battle_invitations(db_pool)
  return setInterval(() => void delete_stale_battle_invitations(db_pool), 10 * 60 * 1000)
}

async function targets_by_invitation_ids(ids) {
  if (!ids.length) return new Map()
  const { rows } = await pool.query(
    `SELECT bit.invitation_id AS inv_id, u.id, u.name, bit.response
     FROM battle_invitation_targets bit
     JOIN users u ON u.id = bit.user_id
     WHERE bit.invitation_id = ANY($1::int[])
     ORDER BY u.name ASC`,
    [ids]
  )
  const map = new Map()
  rows.forEach((r) => {
    const arr = map.get(r.inv_id) ?? []
    arr.push({ id: r.id, name: r.name, response: r.response })
    map.set(r.inv_id, arr)
  })
  return map
}

router.get('/invitations', async (req, res) => {
  const my_id = Number(req.user.id)

  try {
    await delete_stale_battle_invitations(pool)

    const { rows: out_rows } = await pool.query(
      `SELECT bi.id, bi.mode, bi.status, bi.created_at, bi.config,
              bs.id AS battle_session_id
       FROM battle_invitations bi
       LEFT JOIN battle_sessions bs ON bs.invitation_id = bi.id
       WHERE bi.from_user_id = $1
       ORDER BY bi.created_at DESC
       LIMIT 50`,
      [my_id]
    )

    const { rows: in_rows } = await pool.query(
      `SELECT bi.id, bi.mode, bi.status AS invitation_status, bi.created_at, bi.config,
              fu.id AS from_uid, fu.name AS from_uname,
              bit.response AS my_response,
              bs.id AS battle_session_id
       FROM battle_invitations bi
       JOIN battle_invitation_targets bit
         ON bit.invitation_id = bi.id AND bit.user_id = $1
       JOIN users fu ON fu.id = bi.from_user_id
       LEFT JOIN battle_sessions bs ON bs.invitation_id = bi.id
       ORDER BY bi.created_at DESC
       LIMIT 50`,
      [my_id]
    )

    const all_ids = [...out_rows.map((r) => r.id), ...in_rows.map((r) => r.id)]
    const targ_map = await targets_by_invitation_ids(all_ids)

    const outgoing = out_rows.map((r) => ({
      id: r.id,
      mode: r.mode,
      status: r.status,
      created_at: r.created_at,
      config: r.config || {},
      battle_session_id: r.battle_session_id,
      targets: targ_map.get(r.id) ?? [],
    }))

    const incoming = in_rows.map((r) => {
      const invitation_status = r.invitation_status
      const my_response = r.my_response
      const needs_action =
        invitation_status === 'pending' && my_response === 'pending'
      return {
        id: r.id,
        mode: r.mode,
        invitation_status,
        my_response,
        needs_action,
        created_at: r.created_at,
        config: r.config || {},
        battle_session_id: r.battle_session_id,
        from_user: { id: r.from_uid, name: r.from_uname },
        targets: targ_map.get(r.id) ?? [],
      }
    })

    res.json({ outgoing, incoming })
  } catch (err) {
    console.error('battle invitations get:', err)
    res.status(500).json({ error: err.message })
  }
})

/**
 * POST body: { mode, target_user_ids, n_questions?, question_types?, topic?, battle_time_limit_minutes?, difficulty? }
 */
router.post('/invitations', async (req, res) => {
  const my_id = Number(req.user.id)
  const { mode, target_user_ids } = req.body ?? {}

  if (!Number.isFinite(my_id)) {
    return res.status(400).json({ error: 'Ongeldige gebruiker' })
  }
  if (mode !== '1v1' && mode !== 'team') {
    return res.status(400).json({ error: 'Ongeldige modus' })
  }
  if (!Array.isArray(target_user_ids)) {
    return res.status(400).json({ error: 'target_user_ids moet een array zijn' })
  }

  const raw = target_user_ids.map((x) => Number(x)).filter((x) => Number.isFinite(x) && x > 0)
  const ids = [...new Set(raw)].sort((a, b) => a - b)
  if (ids.includes(my_id)) {
    return res.status(400).json({ error: 'Je kunt jezelf niet uitnodigen' })
  }
  if (mode === '1v1' && ids.length !== 1) {
    return res.status(400).json({ error: '1 tegen 1: kies precies één tegenstander' })
  }
  if (mode === 'team' && ids.length < 1) {
    return res.status(400).json({ error: 'Team: minstens één teammate' })
  }

  const config = parse_battle_config(req.body)

  try {
    const { rows } = await pool.query(
      `SELECT id FROM users WHERE role = 'student' AND id = ANY($1::int[])`,
      [ids]
    )
    if (rows.length !== ids.length) {
      return res.status(400).json({ error: 'Alle deelnemers moeten een student-account zijn' })
    }
  } catch (err) {
    console.error('battle invitations validate:', err)
    return res.status(500).json({ error: err.message })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { rows: ins_rows } = await client.query(
      `INSERT INTO battle_invitations (from_user_id, mode, status, config)
       VALUES ($1, $2, 'pending', $3::jsonb)
       RETURNING id, mode, status, created_at, config`,
      [my_id, mode, JSON.stringify(config)]
    )
    const inv = ins_rows[0]

    for (const uid of ids) {
      await client.query(
        `INSERT INTO battle_invitation_targets (invitation_id, user_id)
         VALUES ($1, $2)`,
        [inv.id, uid]
      )
    }

    await client.query('COMMIT')

    const { rows: targ } = await pool.query(
      `SELECT u.id, u.name, bit.response
       FROM battle_invitation_targets bit
       JOIN users u ON u.id = bit.user_id
       WHERE bit.invitation_id = $1
       ORDER BY u.name`,
      [inv.id]
    )

    res.status(201).json({
      invitation: {
        id: inv.id,
        mode: inv.mode,
        status: inv.status,
        created_at: inv.created_at,
        config,
        targets: targ.map((t) => ({ id: t.id, name: t.name, response: t.response })),
      },
    })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('battle invitations post:', err)
    res.status(500).json({ error: err.message })
  } finally {
    client.release()
  }
})

router.post('/invitations/:invitationId/respond', async (req, res) => {
  const my_id = Number(req.user.id)
  const invitation_id = Number(req.params.invitationId)
  const decision = req.body?.decision

  if (!Number.isFinite(my_id)) {
    return res.status(400).json({ error: 'Ongeldige gebruiker' })
  }
  if (!Number.isFinite(invitation_id)) {
    return res.status(400).json({ error: 'Ongeldige uitnodiging' })
  }
  if (decision !== 'accept' && decision !== 'decline') {
    return res.status(400).json({ error: 'Kies accept of decline' })
  }

  const client = await pool.connect()

  async function tally(client_, inv_id) {
    const { rows } = await client_.query(
      `SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE response = 'accepted')::int AS accepted,
          COUNT(*) FILTER (WHERE response = 'declined')::int AS declined,
          COUNT(*) FILTER (WHERE response = 'pending')::int AS pending
       FROM battle_invitation_targets
       WHERE invitation_id = $1`,
      [inv_id]
    )
    return rows[0]
  }

  try {
    await client.query('BEGIN')

    const { rows: hdr } = await client.query(
      `SELECT id, from_user_id, status
       FROM battle_invitations WHERE id = $1 FOR UPDATE`,
      [invitation_id]
    )
    const inv = hdr[0]
    if (!inv) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Uitnodiging niet gevonden' })
    }
    if (inv.from_user_id === my_id) {
      await client.query('ROLLBACK')
      return res.status(403).json({ error: 'Je kunt niet op eigen uitnodiging reageren' })
    }
    if (inv.status !== 'pending') {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Deze uitnodiging is al afgerond' })
    }

    const { rows: mine } = await client.query(
      `SELECT response FROM battle_invitation_targets WHERE invitation_id = $1 AND user_id = $2 FOR UPDATE`,
      [invitation_id, my_id]
    )
    if (!mine.length) {
      await client.query('ROLLBACK')
      return res.status(403).json({ error: 'Je bent geen uitgenodigde bij deze uitnodiging' })
    }
    if (mine[0].response !== 'pending') {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Je hebt hier al op gereageerd' })
    }

    if (decision === 'decline') {
      await client.query(`UPDATE battle_invitations SET status = 'declined' WHERE id = $1`, [
        invitation_id,
      ])
      await client.query(
        `UPDATE battle_invitation_targets SET response = 'declined' WHERE invitation_id = $1`,
        [invitation_id]
      )
    } else {
      await client.query(
        `UPDATE battle_invitation_targets SET response = 'accepted' WHERE invitation_id = $1 AND user_id = $2`,
        [invitation_id, my_id]
      )
      const t = await tally(client, invitation_id)
      if (Number(t.pending) === 0 && Number(t.total) > 0) {
        await client.query(`UPDATE battle_invitations SET status = 'accepted' WHERE id = $1`, [
          invitation_id,
        ])
      }
    }

    await client.query('COMMIT')

    const { rows: out } = await pool.query(
      `SELECT id, mode, status, created_at, config FROM battle_invitations WHERE id = $1`,
      [invitation_id]
    )
    const { rows: tg } = await pool.query(
      `SELECT u.id, u.name, bit.response
       FROM battle_invitation_targets bit
       JOIN users u ON u.id = bit.user_id
       WHERE bit.invitation_id = $1
       ORDER BY u.name`,
      [invitation_id]
    )

    res.json({
      invitation: {
        ...out[0],
        targets: tg.map((t) => ({
          id: t.id,
          name: t.name,
          response: t.response,
        })),
      },
    })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('battle invitations respond:', err)
    res.status(500).json({ error: err.message })
  } finally {
    client.release()
  }
})

/** Host of uitgenodigde: volledige uitnodiging (en eventuele sessie via CASCADE) verwijderen. */
router.delete('/invitations/:invitationId', async (req, res) => {
  const my_id = Number(req.user.id)
  const invitation_id = Number(req.params.invitationId)

  if (!Number.isFinite(my_id)) {
    return res.status(400).json({ error: 'Ongeldige gebruiker' })
  }
  if (!Number.isFinite(invitation_id)) {
    return res.status(400).json({ error: 'Ongeldige uitnodiging' })
  }

  try {
    const { rowCount } = await pool.query(
      `DELETE FROM battle_invitations bi
       WHERE bi.id = $1
       AND (
         bi.from_user_id = $2
         OR EXISTS (
           SELECT 1 FROM battle_invitation_targets t
           WHERE t.invitation_id = bi.id AND t.user_id = $2
         )
       )`,
      [invitation_id, my_id]
    )
    if (!rowCount) {
      return res.status(404).json({ error: 'Uitnodiging niet gevonden of je hoort er niet bij' })
    }
    res.status(204).end()
  } catch (err) {
    console.error('battle invitation delete:', err)
    res.status(500).json({ error: err.message })
  }
})

/** Alleen host; uitnodiging geaccepteerd; vragen via n8n. */
router.post('/sessions/start', async (req, res) => {
  const my_id = Number(req.user.id)
  const invitation_id = Number(req.body?.invitation_id)
  if (!Number.isFinite(invitation_id)) {
    return res.status(400).json({ error: 'invitation_id ontbreekt' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows: inv_rows } = await client.query(
      `SELECT id, from_user_id, status, config, mode
       FROM battle_invitations WHERE id = $1 FOR UPDATE`,
      [invitation_id]
    )
    const inv = inv_rows[0]
    if (!inv) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Uitnodiging niet gevonden' })
    }
    if (inv.from_user_id !== my_id) {
      await client.query('ROLLBACK')
      return res.status(403).json({ error: 'Alleen de host kan de battle starten' })
    }
    if (inv.status !== 'accepted') {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Iedereen moet eerst accepteren' })
    }

    const { rows: ex } = await client.query(
      `SELECT id FROM battle_sessions WHERE invitation_id = $1`,
      [invitation_id]
    )
    if (ex.length) {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Er is al een battle gestart voor deze uitnodiging' })
    }

    const raw_cfg = typeof inv.config === 'object' && inv.config ? inv.config : {}
    const cfg = { ...parse_battle_config({}), ...raw_cfg }
    const n_questions = Math.min(50, Math.max(5, Number(cfg.n_questions) || 5))
    const question_types = cfg.question_types || 'mixed'
    const topic = cfg.topic || 'Statistiek en kansrekening'
    const difficulty = cfg.difficulty || 'intermediate'

    let n8n_data
    try {
      n8n_data = await fetch_n8n_battle_questions({
        n_questions,
        question_types,
        topic,
        difficulty,
      })
    } catch (e) {
      await client.query('ROLLBACK')
      if (e.code === 'NO_N8N') return res.status(503).json({ error: e.message })
      return res.status(502).json({ error: e.message || 'n8n-fout' })
    }

    let questions = normalize_battle_questions(n8n_data.questions)
    questions = questions.slice(0, n_questions)
    if (!questions.length) {
      await client.query('ROLLBACK')
      return res.status(502).json({ error: 'Geen vragen ontvangen van n8n' })
    }

    const started_at = new Date()
    const hard_end_at = new Date(started_at.getTime() + HARD_LIMIT_MS)
    let soft_end_at = null
    if (cfg.battle_time_limit_minutes != null) {
      soft_end_at = new Date(started_at.getTime() + Number(cfg.battle_time_limit_minutes) * 60 * 1000)
      if (soft_end_at > hard_end_at) soft_end_at = hard_end_at
    }
    const current_round_deadline = new Date(
      started_at.getTime() + PER_QUESTION_SECONDS * 1000
    )

    const { rows: ins_s } = await client.query(
      `INSERT INTO battle_sessions (
         invitation_id, created_by_user_id, status, topic, questions, n_questions,
         question_types, per_question_seconds, battle_time_limit_minutes,
         started_at, hard_end_at, soft_end_at, current_index, current_round_deadline
       ) VALUES ($1,$2,'active',$3,$4::jsonb,$5,$6,$7,$8,$9,$10,$11,0,$12)
       RETURNING id`,
      [
        invitation_id,
        my_id,
        topic,
        JSON.stringify(questions),
        Math.min(questions.length, n_questions),
        question_types,
        PER_QUESTION_SECONDS,
        cfg.battle_time_limit_minutes ?? null,
        started_at,
        hard_end_at,
        soft_end_at,
        current_round_deadline,
      ]
    )
    const session_id = ins_s[0].id

    const player_ids = new Set([inv.from_user_id])
    const { rows: trows } = await client.query(
      `SELECT user_id FROM battle_invitation_targets WHERE invitation_id = $1 AND response = 'accepted'`,
      [invitation_id]
    )
    trows.forEach((r) => player_ids.add(r.user_id))

    for (const uid of player_ids) {
      await client.query(
        `INSERT INTO battle_player_state (session_id, user_id, correct_count, answers)
         VALUES ($1, $2, 0, '[]'::jsonb)`,
        [session_id, uid]
      )
    }

    await client.query('COMMIT')
    res.status(201).json({ session_id })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('battle sessions start:', err)
    res.status(500).json({ error: err.message })
  } finally {
    client.release()
  }
})

router.get('/sessions/:sessionId/state', async (req, res) => {
  const session_id = Number(req.params.sessionId)
  const my_id = Number(req.user.id)
  if (!Number.isFinite(session_id)) {
    return res.status(400).json({ error: 'Ongeldige sessie' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    let sess = await session_tick(client, session_id)
    if (sess && sess.status === 'ended') {
      await try_settle_battle_rewards(client, session_id)
    }
    await client.query('COMMIT')

    if (!sess) return res.status(404).json({ error: 'Sessie niet gevonden' })

    const { rows: me } = await pool.query(
      `SELECT 1 FROM battle_player_state WHERE session_id = $1 AND user_id = $2`,
      [session_id, my_id]
    )
    if (!me.length) return res.status(403).json({ error: 'Je doet niet mee aan deze battle' })

    const { rows: inv_r } = await pool.query(
      `SELECT mode FROM battle_invitations WHERE id = $1`,
      [sess.invitation_id]
    )
    const battle_mode = inv_r[0]?.mode === '1v1' ? '1v1' : 'team'

    const questions = parse_json_array(sess.questions)
    const idx = sess.current_index
    const current_q = sess.status === 'active' && idx < questions.length ? questions[idx] : null

    const { rows: players } = await pool.query(
      `SELECT bps.user_id, bps.correct_count, bps.xp_pending_claim, bps.answers, u.name
       FROM battle_player_state bps
       JOIN users u ON u.id = bps.user_id
       WHERE bps.session_id = $1
       ORDER BY u.name ASC`,
      [session_id]
    )

    const participants = players.map((p) => {
      const answers = parse_json_array(p.answers)
      const cur = answers.find((a) => a && a.i === idx)
      return {
        user_id: p.user_id,
        name: p.name,
        correct_count: p.correct_count,
        is_you: p.user_id === my_id,
        answered_current: !!cur,
        timed_out_current: cur ? !!cur.timed_out : false,
      }
    })

    const my_row = players.find((p) => p.user_id === my_id)
    const my_answers = parse_json_array(my_row?.answers)
    const my_correct = my_row?.correct_count ?? 0
    const battle_xp_pending =
      sess.status === 'ended' ? Math.max(0, Number(my_row?.xp_pending_claim) || 0) : 0
    const my_podium_rank =
      sess.status === 'ended' ? competition_rank_for_user(players, my_id) : null

    res.json({
      session_id: sess.id,
      status: sess.status,
      ended_reason: sess.ended_reason ?? null,
      battle_mode,
      battle_xp_pending,
      my_podium_rank,
      current_index: idx,
      n_questions: sess.n_questions,
      question: strip_question_for_client(current_q),
      current_round_deadline: sess.current_round_deadline,
      hard_end_at: sess.hard_end_at,
      soft_end_at: sess.soft_end_at,
      per_question_seconds: sess.per_question_seconds,
      my_correct_count: my_correct,
      my_answered_current: my_answers.some((a) => a && a.i === idx),
      participants,
    })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('battle state:', err)
    res.status(500).json({ error: err.message })
  } finally {
    client.release()
  }
})

router.post('/sessions/:sessionId/claim-xp', async (req, res) => {
  const session_id = Number(req.params.sessionId)
  const my_id = Number(req.user.id)
  if (!Number.isFinite(session_id)) {
    return res.status(400).json({ error: 'Ongeldige sessie' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows: s } = await client.query(
      `SELECT status FROM battle_sessions WHERE id = $1 FOR UPDATE`,
      [session_id]
    )
    if (!s.length || s[0].status !== 'ended') {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Battle is niet afgerond' })
    }
    await try_settle_battle_rewards(client, session_id)
    const { rows: pl } = await client.query(
      `SELECT xp_pending_claim FROM battle_player_state WHERE session_id = $1 AND user_id = $2 FOR UPDATE`,
      [session_id, my_id]
    )
    if (!pl.length) {
      await client.query('ROLLBACK')
      return res.status(403).json({ error: 'Geen deelnemer' })
    }
    const pending = Math.max(0, Number(pl[0].xp_pending_claim) || 0)
    if (pending <= 0) {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Geen battle-XP om te claimen' })
    }
    await client.query(
      `UPDATE battle_player_state SET xp_pending_claim = 0 WHERE session_id = $1 AND user_id = $2`,
      [session_id, my_id]
    )
    const { rows: ur } = await client.query(`SELECT xp_total FROM users WHERE id = $1 FOR UPDATE`, [
      my_id,
    ])
    const new_xp = Math.max(0, Number(ur[0].xp_total) || 0) + pending
    const new_lv = level_from_xp(new_xp)
    await client.query(`UPDATE users SET xp_total = $1, level = $2 WHERE id = $3`, [
      new_xp,
      new_lv,
      my_id,
    ])
    await client.query('COMMIT')
    res.json({
      ok: true,
      xp_gained: pending,
      xp_total: new_xp,
      level: new_lv,
      xp_pending_claim: 0,
    })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('battle claim-xp:', err)
    res.status(500).json({ error: err.message })
  } finally {
    client.release()
  }
})

/** body: { answer: string | number } — mcq: index als getal, open: tekst */
router.post('/sessions/:sessionId/answer', async (req, res) => {
  const session_id = Number(req.params.sessionId)
  const my_id = Number(req.user.id)
  const answer = req.body?.answer

  if (!Number.isFinite(session_id)) {
    return res.status(400).json({ error: 'Ongeldige sessie' })
  }
  if (answer === undefined || answer === null) {
    return res.status(400).json({ error: 'answer ontbreekt' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    let sess = await session_tick(client, session_id)
    if (!sess || sess.status !== 'active') {
      await client.query('COMMIT')
      return res.status(400).json({ error: 'Battle is niet actief' })
    }

    const questions = parse_json_array(sess.questions)
    const idx = sess.current_index
    const q = questions[idx]
    if (!q) {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Geen vraag actief' })
    }

    const now = new Date()
    if (now > new Date(sess.current_round_deadline)) {
      sess = await session_tick(client, session_id)
      await client.query('COMMIT')
      return res.status(400).json({ error: 'Tijd voor deze vraag is om' })
    }

    const { rows: pl } = await client.query(
      `SELECT answers, correct_count FROM battle_player_state
       WHERE session_id = $1 AND user_id = $2 FOR UPDATE`,
      [session_id, my_id]
    )
    if (!pl.length) {
      await client.query('ROLLBACK')
      return res.status(403).json({ error: 'Geen deelnemer' })
    }

    let answers = parse_json_array(pl[0].answers)
    if (answers.some((a) => a && a.i === idx)) {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Je hebt al geantwoord op deze vraag' })
    }

    const ok = grade_answer(q, answer)
    answers = [...answers, { i: idx, ok, timed_out: false }]
    const new_cc = Number(pl[0].correct_count) + (ok ? 1 : 0)

    await client.query(
      `UPDATE battle_player_state SET answers = $1::jsonb, correct_count = $2
       WHERE session_id = $3 AND user_id = $4`,
      [JSON.stringify(answers), new_cc, session_id, my_id]
    )

    sess = await maybe_advance_all_answered(client, await load_session(client, session_id, true))
    await client.query('COMMIT')

    res.json({ ok: true, correct: ok })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('battle answer:', err)
    res.status(500).json({ error: err.message })
  } finally {
    client.release()
  }
})

module.exports = router
module.exports.delete_stale_battle_invitations = delete_stale_battle_invitations
module.exports.schedule_stale_battle_invitation_cleanup = schedule_stale_battle_invitation_cleanup
