const express = require('express')
const fs = require('fs')
const path = require('path')
const { require_auth } = require('../middleware/auth')

const router = express.Router()
const exams = require('../../exams/exams.json')
const webhook = process.env.N8N_CHAT_WEBHOOK
router.use(require_auth)

router.get('/', (_req, res) => {
  res.json(exams.map(({ id, title, year, questions }) => ({
    id, title, year,
    questions: questions.map(({ id, title, text }) => ({ id, title, text })),
  })))
})

router.get('/:examId/pdf', (req, res) => {
  const exam = exams.find(e => e.id === req.params.examId)
  if (!exam) return res.status(404).json({ error: 'Tentamen niet gevonden' })
  const file = path.join(__dirname, '../../exams', exam.file)
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `inline; filename="${exam.file}"`)
  fs.createReadStream(file).on('error', () => res.status(500).end()).pipe(res)
})

router.post('/:examId/questions/:questionId/help', async (req, res) => {
  const exam = exams.find(e => e.id === req.params.examId)
  const question = exam?.questions.find(q => q.id === req.params.questionId)
  if (!question) return res.status(404).json({ error: 'Vraag niet gevonden' })
  const mode = req.body?.mode
  const attempt = typeof req.body?.attempt === 'string' ? req.body.attempt.trim().slice(0, 4000) : ''
  if (!['hint', 'feedback'].includes(mode)) return res.status(400).json({ error: 'Ongeldige oefenmodus' })
  if (mode === 'feedback' && attempt.length < 10) {
    return res.status(400).json({ error: 'Schrijf eerst je eigen antwoord of aanpak op (minimaal 10 tekens).' })
  }
  if (mode === 'hint' && question.id.startsWith('1.')) {
    return res.json({
      output: 'Lees de kern van de vraag nog eens. Vergelijk de definities van de antwoordopties in je lesmateriaal, streep opties weg die over iets anders gaan en noteer waarom jouw overgebleven keuze past.',
      ai_generated: false,
    })
  }
  if (!webhook) return res.status(503).json({ error: 'Aton is niet geconfigureerd' })

  const guidance = mode === 'hint'
    ? 'Geef alleen een korte eerste hint en de relevante formule of denkrichting. Geef geen eindantwoord, geen juiste meerkeuzeletter en geen volledige uitwerking. Vraag de student om zelf een stap te proberen.'
    : 'Bespreek de poging van de student vriendelijk en geef daarna een uitgewerkte AI-uitleg met formule, tussenstappen en conclusie. Er is geen officieel antwoordmodel: presenteer je beoordeling als een beredeneerde AI-inschatting, niet als vaststaand correctienorm. Als de opgave een afbeelding vereist die niet in de tekst staat, benoem die beperking en verzin geen details.'
  const prompt = `OEFENEN MET OUD TENTAMEN (${exam.title}, vraag ${question.id}). Dit is oefenmateriaal, geen actuele toets. Gebruik de leerboeken voor theorie, maar behandel deze vraag als de opgave van de student. ${guidance}\n\nOPGAVE:\n${question.text}\n\n${mode === 'feedback' ? `POGING VAN DE STUDENT:\n${attempt}` : 'De student heeft nog geen poging ingediend.'}`
  try {
    const upstream = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'sendMessage', sessionId: `exam-${req.user.id}-${exam.id}-${question.id}`, chatInput: prompt, dsce_auth_token: req.headers.authorization.slice(7) }),
      signal: AbortSignal.timeout(120000),
    })
    const data = await upstream.json().catch(() => ({}))
    if (!upstream.ok) return res.status(502).json({ error: 'Aton kon deze vraag niet verwerken' })
    res.json({ output: data.output || data.text || 'Geen antwoord ontvangen', ai_generated: true })
  } catch (err) {
    console.error('Exam help failed:', err)
    res.status(502).json({ error: 'Aton is tijdelijk niet bereikbaar' })
  }
})

module.exports = router
