'use strict'

const fs = require('fs')
const path = require('path')

const MIGRATION_ID = 'builtin_catalog_to_admin_v1'

function normalize_quiz_payload(body, moduleTitle, moduleUuid) {
  const title = String((body && body.title) || moduleTitle || 'Oefentoets').trim()
  const raw = body && Array.isArray(body.questions) ? body.questions : []
  const questions = raw.map((q, i) => {
    const qid = String(q.id || `q${i + 1}`)
    if (q.type === 'open') {
      let correct =
        q.correctAnswer != null && String(q.correctAnswer).trim() !== ''
          ? String(q.correctAnswer)
          : ''
      if (!correct && Array.isArray(q.keywords) && q.keywords.length > 0) {
        correct = String(q.keywords[0])
      }
      return {
        id: qid,
        type: 'open',
        question: String(q.question || ''),
        explanation: String(q.explanation || ''),
        correctAnswer: correct,
        answerText: q.answerText != null ? String(q.answerText) : '',
        calculationText: q.calculationText != null ? String(q.calculationText) : '',
        wrongExplanation: q.wrongExplanation != null ? String(q.wrongExplanation) : undefined,
      }
    }
    const options = Array.isArray(q.options) && q.options.length >= 2 ? q.options.map(String) : ['A', 'B', 'C', 'D']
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
  return {
    id: moduleUuid,
    moduleId: moduleUuid,
    title,
    questions,
  }
}

function load_catalog() {
  const json_path = path.join(__dirname, 'builtin_catalog.json')
  const raw = fs.readFileSync(json_path, 'utf8')
  return JSON.parse(raw)
}

/**
 * Eenmalig: catalogus uit builtin_catalog.json als user_modules/user_quizzes onder admin (Roy).
 * Zet voortgang van oude numerieke module_id 1–4 om naar nieuwe UUIDs.
 */
async function migrate_builtin_modules_to_admin(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id          TEXT PRIMARY KEY,
      applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  const { rows: done } = await pool.query('SELECT 1 FROM schema_migrations WHERE id = $1', [MIGRATION_ID])
  if (done.length > 0) return

  const email_override = process.env.BUILTIN_MODULE_ADMIN_EMAIL
  let admin_rows
  if (email_override) {
    admin_rows = (
      await pool.query(
        `SELECT id FROM users WHERE role = 'admin' AND LOWER(email) = LOWER($1) LIMIT 1`,
        [email_override.trim()]
      )
    ).rows
  }
  if (!admin_rows?.length) {
    admin_rows = (
      await pool.query(
        `SELECT id FROM users WHERE role = 'admin' AND (
          LOWER(COALESCE(name, '')) LIKE '%roy%'
          OR LOWER(COALESCE(email, '')) LIKE '%roy%'
        ) ORDER BY id LIMIT 1`
      )
    ).rows
  }
  if (!admin_rows.length) {
    admin_rows = (await pool.query(`SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1`)).rows
  }

  if (!admin_rows.length) {
    console.log('migrate_builtin_modules: geen admin-gebruiker; overslaan tot er een admin bestaat.')
    return
  }

  const admin_id = admin_rows[0].id
  if (!email_override) {
    const { rows: u } = await pool.query(`SELECT name, email FROM users WHERE id = $1`, [admin_id])
    const n = u[0]
    const looks_roy =
      n &&
      (String(n.name).toLowerCase().includes('roy') || String(n.email).toLowerCase().includes('roy'))
    if (!looks_roy) {
      console.warn(
        'migrate_builtin_modules: geen Roy gevonden; eerste admin (id=%s, %s) krijgt de ingebouwde catalogus.',
        admin_id,
        n ? `${n.name} <${n.email}>` : '?'
      )
    }
  }

  const { entries } = load_catalog()
  if (!Array.isArray(entries) || entries.length === 0) {
    console.warn('migrate_builtin_modules: builtin_catalog.json leeg; overslaan.')
    return
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const legacy_to_uuid = {}
    for (const entry of entries) {
      const { rows } = await client.query(
        `INSERT INTO user_modules (user_id, payload) VALUES ($1, $2::jsonb) RETURNING id`,
        [admin_id, JSON.stringify(entry.payload)]
      )
      const module_uuid = rows[0].id
      legacy_to_uuid[entry.legacy_id] = module_uuid
      const quizPayload = normalize_quiz_payload(entry.quiz, entry.payload.title, module_uuid)
      await client.query(
        `INSERT INTO user_quizzes (module_id, user_id, payload) VALUES ($1::uuid, $2, $3::jsonb)`,
        [module_uuid, admin_id, JSON.stringify(quizPayload)]
      )
    }

    const legacy_ids = Object.keys(legacy_to_uuid).map(Number)
    for (const lid of legacy_ids) {
      const uuid = legacy_to_uuid[lid]
      await client.query(
        `INSERT INTO user_progress_custom (user_id, module_id, score, completed, xp_pending_claim, updated_at)
         SELECT user_id, $1::uuid, score, completed, COALESCE(xp_pending_claim, 0), updated_at
         FROM user_progress WHERE module_id = $2
         ON CONFLICT (user_id, module_id) DO UPDATE SET
           score = EXCLUDED.score,
           completed = EXCLUDED.completed,
           xp_pending_claim = EXCLUDED.xp_pending_claim,
           updated_at = EXCLUDED.updated_at`,
        [uuid, lid]
      )
    }

    await client.query(`DELETE FROM user_progress WHERE module_id = ANY($1::int[])`, [legacy_ids])

    await client.query(`INSERT INTO schema_migrations (id) VALUES ($1)`, [MIGRATION_ID])
    await client.query('COMMIT')
    console.log(
      'migrate_builtin_modules: %d module(s) toegevoegd voor admin user_id=%s',
      entries.length,
      admin_id
    )
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('migrate_builtin_modules mislukt:', err)
    throw err
  } finally {
    client.release()
  }
}

module.exports = { migrate_builtin_modules_to_admin }
