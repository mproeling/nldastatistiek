const express = require('express')
const { pool } = require('../db')
const { require_auth, require_admin } = require('../middleware/auth')

const router = express.Router()
router.use(require_auth)

const ICONS = new Set(['BarChart2', 'Dices', 'TrendingUp', 'FlaskConical'])

function default_module_payload(body) {
  const b = body || {}
  let visuals
  if (Array.isArray(b.visuals) && b.visuals.length > 0) {
    visuals = b.visuals
  } else if (b.visual && typeof b.visual === 'object' && !Array.isArray(b.visual)) {
    visuals = [b.visual]
  } else {
    visuals = undefined
  }
  const firstVisual = Array.isArray(visuals) && visuals.length > 0 ? visuals[0] : undefined
  return {
    title: String(b.title || 'Nieuwe module').trim() || 'Nieuwe module',
    subtitle: String(b.subtitle || '').trim(),
    description: String(b.description || '').trim(),
    icon: ICONS.has(b.icon) ? b.icon : 'BarChart2',
    colorClass: String(b.colorClass || 'text-gold border-gold/30 bg-gold/10'),
    accentColor: String(b.accentColor || '#d4af37'),
    difficulty: ['beginner', 'intermediate', 'advanced'].includes(b.difficulty) ? b.difficulty : 'beginner',
    topics: Array.isArray(b.topics) ? b.topics : [],
    flashcards: Array.isArray(b.flashcards)
      ? b.flashcards.map(fc => ({
          front: String(fc.front || ''),
          back: String(fc.back || ''),
        }))
      : [],
    visual: firstVisual,
    visuals,
    summary: b.summary != null ? String(b.summary) : '',
    estimatedTime: Math.max(5, Math.min(600, Number(b.estimatedTime) || 30)),
  }
}

function normalize_quiz(body, moduleTitle, moduleUuid) {
  const title = String((body && body.title) || moduleTitle || 'Oefentoets').trim()
  const raw = body && Array.isArray(body.questions) ? body.questions : []
  const questions = raw.map((q, i) => {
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

/** Oude payloads: open vragen met alleen keywords → correctAnswer voor client. */
function coerce_quiz_for_client(quiz) {
  if (!quiz || !Array.isArray(quiz.questions)) return quiz
  return {
    ...quiz,
    questions: quiz.questions.map(q => {
      if (q.type !== 'open') return q
      let ca = q.correctAnswer != null ? String(q.correctAnswer).trim() : ''
      if (!ca && Array.isArray(q.keywords) && q.keywords.length) {
        ca = String(q.keywords[0])
      }
      const { keywords: _kw, sampleAnswer: _sa, ...rest } = q
      return { ...rest, correctAnswer: ca }
    }),
  }
}

function row_payload_to_module(row) {
  const p = row.payload
  return {
    id: row.id,
    title: p.title,
    subtitle: p.subtitle,
    description: p.description,
    icon: p.icon,
    colorClass: p.colorClass,
    accentColor: p.accentColor,
    difficulty: p.difficulty,
    topics: p.topics || [],
    flashcards: p.flashcards || [],
    visual: p.visual,
    visuals:
      Array.isArray(p.visuals) && p.visuals.length > 0
        ? p.visuals
        : p.visual && typeof p.visual === 'object' && !Array.isArray(p.visual)
          ? [p.visual]
          : undefined,
    summary: p.summary || undefined,
    estimatedTime: p.estimatedTime,
    progress: 0,
    isCustom: true,
  }
}

// List custom modules: admins see their own; students see all modules owned by admins.
router.get('/modules', async (req, res) => {
  try {
    const is_admin = req.user.role === 'admin'
    const { rows } = is_admin
      ? await pool.query(
          `SELECT um.id, um.payload, um.updated_at, uq.payload AS quiz_payload
           FROM user_modules um
           LEFT JOIN user_quizzes uq ON uq.module_id = um.id
           WHERE um.user_id = $1
           ORDER BY um.updated_at DESC`,
          [req.user.id]
        )
      : await pool.query(
          `SELECT um.id, um.payload, um.updated_at, uq.payload AS quiz_payload
           FROM user_modules um
           LEFT JOIN user_quizzes uq ON uq.module_id = um.id
           JOIN users owner ON owner.id = um.user_id
           WHERE owner.role = 'admin'
           ORDER BY um.updated_at DESC`
        )
    res.json(
      rows.map(r => {
        const raw_quiz = r.quiz_payload
          ? { ...r.quiz_payload, id: r.id, moduleId: r.id }
          : { id: r.id, moduleId: r.id, title: r.payload.title, questions: [] }
        return {
          module: row_payload_to_module(r),
          quiz: coerce_quiz_for_client(raw_quiz),
          updated_at: r.updated_at,
        }
      })
    )
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/modules', require_admin, async (req, res) => {
  const modPayload = default_module_payload(req.body)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `INSERT INTO user_modules (user_id, payload) VALUES ($1, $2::jsonb) RETURNING id`,
      [req.user.id, JSON.stringify(modPayload)]
    )
    const moduleId = rows[0].id
    const quizPayload = normalize_quiz({ title: modPayload.title, questions: [] }, modPayload.title, moduleId)
    await client.query(
      `INSERT INTO user_quizzes (module_id, user_id, payload) VALUES ($1::uuid, $2, $3::jsonb)`,
      [moduleId, req.user.id, JSON.stringify(quizPayload)]
    )
    await client.query('COMMIT')
    res.status(201).json({
      module: { ...row_payload_to_module({ id: moduleId, payload: modPayload }) },
      quiz: quizPayload,
    })
  } catch (err) {
    await client.query('ROLLBACK')
    res.status(500).json({ error: err.message })
  } finally {
    client.release()
  }
})

router.get('/modules/:id', async (req, res) => {
  try {
    const is_admin = req.user.role === 'admin'
    const { rows } = is_admin
      ? await pool.query(
          `SELECT um.id, um.payload, uq.payload AS quiz_payload
           FROM user_modules um
           LEFT JOIN user_quizzes uq ON uq.module_id = um.id
           WHERE um.id = $1::uuid AND um.user_id = $2`,
          [req.params.id, req.user.id]
        )
      : await pool.query(
          `SELECT um.id, um.payload, uq.payload AS quiz_payload
           FROM user_modules um
           LEFT JOIN user_quizzes uq ON uq.module_id = um.id
           JOIN users owner ON owner.id = um.user_id
           WHERE um.id = $1::uuid AND owner.role = 'admin'`,
          [req.params.id]
        )
    if (!rows.length) {
      return res.status(404).json({ error: 'Niet gevonden' })
    }
    const r = rows[0]
    const module = row_payload_to_module(r)
    const raw_quiz = r.quiz_payload
      ? { ...r.quiz_payload, id: r.id, moduleId: r.id }
      : { id: r.id, moduleId: r.id, title: r.payload.title, questions: [] }
    res.json({ module, quiz: coerce_quiz_for_client(raw_quiz) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.put('/modules/:id', require_admin, async (req, res) => {
  if (
    !req.body ||
    typeof req.body !== 'object' ||
    req.body.module == null ||
    typeof req.body.module !== 'object' ||
    Array.isArray(req.body.module) ||
    req.body.quiz == null ||
    typeof req.body.quiz !== 'object' ||
    Array.isArray(req.body.quiz)
  ) {
    return res.status(400).json({ error: 'Body moet module en quiz bevatten (JSON)' })
  }
  console.log('[PUT] req.body.module.visuals length:', Array.isArray(req.body.module?.visuals) ? req.body.module.visuals.length : 'not array')
  const modPayload = default_module_payload(req.body.module)
  console.log('[PUT] modPayload.visuals length:', Array.isArray(modPayload.visuals) ? modPayload.visuals.length : 'undefined')
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `UPDATE user_modules SET payload = $1::jsonb, updated_at = NOW()
       WHERE id = $2::uuid AND user_id = $3
       RETURNING id`,
      [JSON.stringify(modPayload), req.params.id, req.user.id]
    )
    if (!rows.length) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Niet gevonden' })
    }
    const quizPayload = normalize_quiz(req.body.quiz, modPayload.title, req.params.id)
    await client.query(
      `INSERT INTO user_quizzes (module_id, user_id, payload)
       VALUES ($1::uuid, $2, $3::jsonb)
       ON CONFLICT (module_id) DO UPDATE
         SET payload = EXCLUDED.payload, updated_at = NOW()`,
      [req.params.id, req.user.id, JSON.stringify(quizPayload)]
    )
    await client.query('COMMIT')
    res.json({
      module: row_payload_to_module({ id: req.params.id, payload: modPayload }),
      quiz: quizPayload,
    })
  } catch (err) {
    await client.query('ROLLBACK')
    res.status(500).json({ error: err.message })
  } finally {
    client.release()
  }
})

router.delete('/modules/:id', require_admin, async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      `DELETE FROM user_modules WHERE id = $1::uuid AND user_id = $2`,
      [req.params.id, req.user.id]
    )
    if (!rowCount) {
      return res.status(404).json({ error: 'Niet gevonden' })
    }
    res.status(204).send()
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
