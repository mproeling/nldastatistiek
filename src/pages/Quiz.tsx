import { useState, useEffect, useRef, useMemo } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, RotateCcw, CheckCircle, XCircle, Sparkles } from 'lucide-react'
import Navbar from '../components/Navbar'
import XpClaimButton from '../components/XpClaimButton'
import TypeWriter from '../components/TypeWriter'
import { useStudent } from '../context/StudentContext'
import { useLearningContent } from '../context/LearningContentContext'
import type { Question, Quiz, QuizChatQuestionSnapshot } from '../types'
import { quizzes as builtin_quizzes } from '../data/quizData'
import { is_question_correct } from '../utils/quizScoring'

/** Twee leervelden: model heeft antwoord + berekening, of de vraagstelling vraagt expliciet om uitwerking. */
function open_question_uses_pair_fields (q: Question): boolean {
  const m_at = (q.answerText || '').trim()
  const m_ct = (q.calculationText || '').trim()
  if (m_at && m_ct) return true
  if (m_at && /(bereken|uitwerking|tussen|laat je)/i.test(q.question || '')) return true
  return false
}

export default function Quiz(): JSX.Element {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { student, aiSettings, updateProgress, setCurrentQuizChatContext, claimModuleXp, progress } = useStudent()
  const { get_quiz, find_module } = useLearningContent()

  const quiz = useMemo((): Quiz | undefined => {
    if (!id) return undefined
    return get_quiz(id) ?? builtin_quizzes[id as keyof typeof builtin_quizzes]
  }, [id, get_quiz])

  const [step, setStep] = useState<'quiz' | 'results'>('quiz')
  const [current, setCurrent] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [openAnswer, setOpenAnswer] = useState('')
  /** Tussenstappen / berekening; gecombineerd met openAnswer wanneer het model in de editor antwoord + berekening heeft. */
  const [open_calculation, set_open_calculation] = useState('')
  const [showFeedback, setShowFeedback] = useState(false)
  const [typingId, setTypingId] = useState<string | null>(null)

  const module = find_module(id)
  const questions = quiz?.questions ?? []
  const current_question =
    quiz && questions.length > 0 && current >= 0 && current < questions.length
      ? questions[current]
      : undefined

  const answer_stored = current_question ? answers[current_question.id] : undefined

  useEffect(() => {
    if (step !== 'quiz') {
      setOpenAnswer('')
      set_open_calculation('')
      return
    }
    if (!current_question || current_question.type !== 'open') {
      setOpenAnswer('')
      set_open_calculation('')
      return
    }
    const stored = (answer_stored as string | undefined) ?? ''
    if (open_question_uses_pair_fields(current_question)) {
      const sep = '\n\n'
      const i = stored.indexOf(sep)
      if (i >= 0) {
        setOpenAnswer(stored.slice(0, i))
        set_open_calculation(stored.slice(i + sep.length))
      } else {
        setOpenAnswer(stored)
        set_open_calculation('')
      }
    } else {
      setOpenAnswer(stored)
      set_open_calculation('')
    }
  }, [
    step,
    current,
    current_question?.id,
    current_question?.type,
    current_question?.answerText,
    current_question?.calculationText,
    answer_stored,
  ])

  useEffect(() => {
    if (step !== 'quiz' || !id || !quiz) {
      setCurrentQuizChatContext(null)
      return
    }
    if (questions.length > 0 && current >= questions.length) {
      setCurrent(0)
      return
    }
    const qn = questions[current]
    if (!qn) {
      setCurrentQuizChatContext(null)
      return
    }
    const snap: QuizChatQuestionSnapshot = {
      module_id: id,
      quiz_title: quiz.title,
      question_number: current + 1,
      question_total: questions.length,
      question_id: qn.id,
      question_type: qn.type,
      question_text: String(qn.question ?? ''),
      mcq_options:
        qn.type === 'mcq' && Array.isArray(qn.options)
          ? qn.options.map((text, i) => ({ num: i + 1, text: String(text) }))
          : undefined,
    }
    setCurrentQuizChatContext(snap)
    return () => setCurrentQuizChatContext(null)
  }, [step, current, id, quiz, questions, setCurrentQuizChatContext])

  const attempt_posted_ref = useRef(false)
  const [saved_attempt_id, set_saved_attempt_id] = useState<number | null>(null)
  const [ai_summary, set_ai_summary] = useState<{ summary: string; suggested_next: string } | null>(null)
  const [ai_summary_loading, set_ai_summary_loading] = useState(false)

  useEffect(() => {
    if (step === 'quiz') {
      attempt_posted_ref.current = false
      set_saved_attempt_id(null)
      set_ai_summary(null)
    }
  }, [step, id])

  useEffect(() => {
    if (!saved_attempt_id) return
    const token = localStorage.getItem('dsce_token')
    if (!token) return

    set_ai_summary_loading(true)
    let cancelled = false

    // Poll every 3s up to 30s for the AI summary (n8n needs time to process)
    let attempts = 0
    const MAX_ATTEMPTS = 10

    async function poll() {
      if (cancelled) return
      try {
        const res = await fetch(`/api/quiz-summaries/${saved_attempt_id}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (res.ok) {
          const data = await res.json()
          if (data.summary) {
            if (!cancelled) {
              set_ai_summary(data)
              set_ai_summary_loading(false)
            }
            return
          }
        }
      } catch { /* ignore */ }

      attempts++
      if (attempts < MAX_ATTEMPTS && !cancelled) {
        setTimeout(poll, 3000)
      } else if (!cancelled) {
        set_ai_summary_loading(false)
      }
    }

    setTimeout(poll, 3000)
    return () => { cancelled = true }
  }, [saved_attempt_id])

  useEffect(() => {
    if (step !== 'results' || !id || !quiz || questions.length === 0) return
    if (attempt_posted_ref.current) return
    const token = localStorage.getItem('dsce_token')
    if (!token) return

    const score = Math.round(
      (questions.filter((qn) => is_question_correct(qn, answers[qn.id])).length / questions.length) * 100
    )
    const detail = questions.map((q) => ({
      question_id: q.id,
      question: String(q.question ?? ''),
      type: q.type,
      user_answer: answers[q.id] || '',
      is_correct: is_question_correct(q, answers[q.id]),
      ...(q.type === 'mcq'
        ? { correct_index: q.correct, options: q.options }
        : { model_answer: q.correctAnswer || '' }),
    }))

    attempt_posted_ref.current = true
    void fetch('/api/quiz-attempts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        module_id: id,
        quiz_title: quiz.title,
        score,
        detail,
      }),
    })
      .then(async (res) => {
        if (!res.ok) {
          attempt_posted_ref.current = false
          const t = await res.text().catch(() => String(res.status))
          console.error('Oefentoets opslaan mislukt:', t)
        } else {
          const data = await res.json()
          if (data?.id) set_saved_attempt_id(data.id)
        }
      })
      .catch((err) => {
        attempt_posted_ref.current = false
        console.error('Oefentoets opslaan mislukt:', err)
      })
  }, [step, id, quiz, questions, answers])

  if (!quiz) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-navy-400">Oefentoets niet gevonden.</p>
        <Link to="/dashboard" className="btn-secondary">Terug naar dashboard</Link>
      </div>
    )
  }

  if (questions.length === 0) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="max-w-2xl mx-auto px-4 pt-24 pb-12 text-center">
          <p className="text-navy-300 mb-4">Deze oefentoets bevat nog geen vragen.</p>
          <Link to={id ? `/module/${id}` : '/dashboard'} className="btn-secondary">Terug naar module</Link>
        </div>
      </div>
    )
  }

  const q = questions[current]
  if (!q) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-navy-400">Ongeldige vraag.</p>
        <Link to="/dashboard" className="btn-secondary">Terug naar dashboard</Link>
      </div>
    )
  }
  const isLast = current === questions.length - 1
  const hasChecked = checked[q.id]
  const isCorrect = hasChecked ? is_question_correct(q, answers[q.id]) : false

  const handleAnswer = (val: string) => {
    if (hasChecked) return
    setAnswers(prev => ({ ...prev, [q.id]: val }))
  }

  const build_open_submitted = (): string => {
    if (q.type === 'open' && open_question_uses_pair_fields(q)) {
      return [openAnswer, open_calculation].map((s) => s.trim()).filter(Boolean).join('\n\n')
    }
    return openAnswer.trim()
  }

  const handleCheck = () => {
    if (hasChecked) return
    const ans = q.type === 'mcq' ? answers[q.id] : build_open_submitted()
    if (!ans) return

    setAnswers(prev => ({ ...prev, [q.id]: ans }))
    setChecked(prev => ({ ...prev, [q.id]: true }))
    setShowFeedback(false)

    const open_split =
      q.type === 'open' &&
      Boolean((q.answerText || '').trim() || (q.calculationText || '').trim())

    if (open_split) {
      setTypingId(null)
      setShowFeedback(true)
    } else {
      const explanationId = Date.now().toString()
      setTypingId(explanationId)
      setTimeout(() => setShowFeedback(true), 100)
    }
  }

  const handleNext = async () => {
    if (isLast) {
      const score = calculateScore()
      if (id) await updateProgress(id, score)
      setStep('results')
    } else {
      setCurrent(c => c + 1)
      setOpenAnswer('')
      set_open_calculation('')
      setShowFeedback(false)
      setTypingId(null)
    }
  }

  const calculateScore = () =>
    Math.round(
      (questions.filter((qn) => is_question_correct(qn, answers[qn.id])).length / questions.length) * 100
    )

  const restart = () => {
    setStep('quiz')
    setCurrent(0)
    setAnswers({})
    setChecked({})
    setOpenAnswer('')
    set_open_calculation('')
    setShowFeedback(false)
    setTypingId(null)
  }

  const quiz_progress_bar = ((current + (hasChecked ? 1 : 0)) / questions.length) * 100

  // Results view
  if (step === 'results') {
    const score = calculateScore()
    const correctCount = questions.filter((qn) => is_question_correct(qn, answers[qn.id])).length

    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="max-w-2xl mx-auto px-4 pt-24 pb-12">
          {/* Score card */}
          <div className="card text-center mb-6">
            <div className={`text-5xl font-bold my-4 ${score >= 60 ? 'text-gold' : 'text-red-400'}`}>
              {score}%
            </div>
            <h2 className="text-2xl font-bold text-navy-50 mb-1">
              {score >= 80 ? 'Uitstekend!' : score >= 60 ? 'Goed gedaan!' : 'Blijven oefenen!'}
            </h2>
            <p className="text-navy-400">
              {correctCount} van {questions.length} vragen correct
            </p>
            {id ? (
              <div className="mt-5 flex justify-center">
                <XpClaimButton
                  pendingXp={progress[id]?.xp_pending_claim ?? 0}
                  onClaim={() => claimModuleXp(id)}
                />
              </div>
            ) : null}
          </div>

          {/* AI Analysis */}
          <div className="card mb-6 border-gold/20">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles size={16} className="text-gold" />
              <div className="text-sm font-semibold text-gold">AI Analyse</div>
            </div>
            {ai_summary ? (
              <div className="space-y-3">
                <p className="text-sm text-navy-200 leading-relaxed">{ai_summary.summary}</p>
                {ai_summary.suggested_next && (
                  <div className="p-3 bg-gold/10 border border-gold/30 rounded-lg text-xs text-gold">
                    Vervolgstap: {ai_summary.suggested_next}
                  </div>
                )}
              </div>
            ) : ai_summary_loading ? (
              <div className="flex items-center gap-2 text-sm text-navy-400">
                <Sparkles size={14} className="animate-pulse text-gold" />
                Aton analyseert je resultaten...
              </div>
            ) : (
              <div className="text-sm text-navy-200 leading-relaxed">
                {score >= 80 ? (
                  <>Je beheerst <strong className="text-navy-50">{quiz.title}</strong> goed! Klaar voor de volgende module.</>
                ) : score >= 60 ? (
                  <>Goede start bij <strong className="text-navy-50">{quiz.title}</strong>! Besteed extra aandacht aan de vragen die fout gingen.</>
                ) : (
                  <>Je hebt extra ondersteuning nodig bij <strong className="text-navy-50">{quiz.title}</strong>. Neem de module opnieuw door via Flashcards en Visualisatie.</>
                )}
              </div>
            )}
          </div>

          {/* Per-question review */}
          <div className="space-y-3 mb-6">
            <div className="text-sm font-semibold text-navy-300">Overzicht per vraag:</div>
            {questions.map((q, idx) => {
      const isQCorrect = is_question_correct(q, answers[q.id])
              return (
                <div
                  key={q.id}
                  className={`flex items-start gap-3 p-3 rounded-xl border text-sm ${
                    isQCorrect
                      ? 'border-emerald-400/30 bg-emerald-400/5'
                      : 'border-red-400/30 bg-red-400/5'
                  }`}
                >
                  {isQCorrect ? (
                    <CheckCircle size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1">
                    <div className="font-medium text-navy-200">Vraag {idx + 1}</div>
                    <div className="text-xs text-navy-400 mt-0.5">{q.question.slice(0, 60)}...</div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Actions */}
          <div className="flex gap-3 justify-center">
            <button onClick={restart} className="btn-secondary">
              <RotateCcw size={16} /> Opnieuw
            </button>
            <button onClick={() => navigate('/dashboard')} className="btn-primary">
              Dashboard <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Quiz view
  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-3xl mx-auto px-4 pt-24 pb-12">
        <Link to={`/module/${id}`} className="flex items-center gap-1 text-navy-400 hover:text-navy-200 mb-6">
          <ChevronLeft size={16} /> Terug naar module
        </Link>

        {/* Progress bar */}
        <div className="mb-6">
          <div className="flex justify-between text-xs text-navy-400 mb-2">
            <span>Vraag {current + 1} van {questions.length}</span>
            <span>{Math.round(quiz_progress_bar)}%</span>
          </div>
          <div className="h-1.5 bg-navy-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gold rounded-full transition-all duration-500"
              style={{ width: `${quiz_progress_bar}%` }}
            />
          </div>
        </div>

        {/* Question card */}
        <div className="card mb-6">
          <h1 className="text-xl font-bold text-navy-50 mb-6">{q.question}</h1>

          {/* MCQ options */}
          {q.type === 'mcq' && q.options && (
            <div className="space-y-2 mb-6">
              {q.options.map((opt, i) => {
                const isSelected = answers[q.id] === String(i)
                const isAnswerCorrect = i === q.correct
                const showCorrect = hasChecked && isAnswerCorrect
                const showWrong = hasChecked && isSelected && !isAnswerCorrect

                return (
                  <button
                    key={i}
                    onClick={() => handleAnswer(String(i))}
                    disabled={hasChecked}
                    className={`w-full text-left px-4 py-3 rounded-lg border transition-colors ${
                      showCorrect
                        ? 'bg-emerald-400/10 border-emerald-400/30 text-emerald-300'
                        : showWrong
                        ? 'bg-red-400/10 border-red-400/30 text-red-300'
                        : isSelected
                        ? 'bg-gold/20 border-gold/50 text-gold'
                        : 'bg-navy-800 border-navy-600 text-navy-300 hover:border-navy-500'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {showCorrect && <CheckCircle size={16} className="shrink-0" />}
                      {showWrong && <XCircle size={16} className="shrink-0" />}
                      <span>{opt}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          {/* Open question: apart antwoord + berekening als die velden in de oefentoets zijn ingevuld */}
          {q.type === 'open' && (() => {
            const m_at = (q.answerText || '').trim()
            const m_ct = (q.calculationText || '').trim()
            if (open_question_uses_pair_fields(q)) {
              return (
                <div className="mb-6 space-y-4">
                  <label className="block">
                    <span className="text-xs text-navy-400">Antwoord (kort)</span>
                    <textarea
                      value={openAnswer}
                      onChange={e => setOpenAnswer(e.target.value)}
                      disabled={hasChecked}
                      placeholder="Kern van je antwoord"
                      className="w-full mt-1 bg-navy-800 border border-navy-600 rounded-xl px-4 py-3 text-navy-100 placeholder-navy-500 min-h-[80px] focus:outline-none focus:border-gold resize-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs text-navy-400">Berekening / tussenstappen</span>
                    <textarea
                      value={open_calculation}
                      onChange={e => set_open_calculation(e.target.value)}
                      disabled={hasChecked}
                      placeholder="Sorteer, noteer, uitwerking…"
                      className="w-full mt-1 bg-navy-800 border border-navy-600 rounded-xl px-4 py-3 text-navy-100 placeholder-navy-500 min-h-[140px] focus:outline-none focus:border-gold resize-none font-mono text-sm"
                    />
                  </label>
                </div>
              )
            }
            return (
              <div className="mb-6">
                <textarea
                  value={openAnswer}
                  onChange={e => setOpenAnswer(e.target.value)}
                  disabled={hasChecked}
                  placeholder={m_ct && !m_at ? 'Typ je berekening of tussenstappen…' : 'Typ je antwoord hier…'}
                  className="w-full bg-navy-800 border border-navy-600 rounded-xl px-4 py-3 text-navy-100 placeholder-navy-500 min-h-[100px] focus:outline-none focus:border-gold resize-none"
                />
              </div>
            )
          })()}

          {/* Feedback bubble */}
          {hasChecked && showFeedback && (() => {
            const open_split =
              q.type === 'open' &&
              Boolean((q.answerText || '').trim() || (q.calculationText || '').trim())
            const fallback_text = isCorrect ? q.explanation : (q.wrongExplanation || q.explanation)
            return (
              <div className={`p-4 rounded-xl border mb-6 ${
                isCorrect
                  ? 'bg-emerald-400/10 border-emerald-400/30'
                  : 'bg-red-400/10 border-red-400/30'
              }`}>
                <div className="flex items-center gap-2 mb-2">
                  {isCorrect ? (
                    <>
                      <CheckCircle size={18} className="text-emerald-400" />
                      <span className="font-semibold text-emerald-400">Correct!</span>
                    </>
                  ) : (
                    <>
                      <XCircle size={18} className="text-red-400" />
                      <span className="font-semibold text-red-400">Niet helemaal...</span>
                    </>
                  )}
                </div>
                <div className="text-sm text-navy-200 leading-relaxed">
                  {open_split ? (
                    <div className="space-y-4">
                      {!isCorrect && (q.wrongExplanation || '').trim() && (
                        <p className="text-navy-300 whitespace-pre-line text-[13px] border-b border-navy-600/80 pb-3">
                          {q.wrongExplanation}
                        </p>
                      )}
                      {(q.answerText || '').trim() && (
                        <div>
                          <div className="text-xs font-semibold text-sky-300 uppercase tracking-wide mb-1.5">
                            Antwoord
                          </div>
                          <div className="whitespace-pre-line">{q.answerText}</div>
                        </div>
                      )}
                      {(q.calculationText || '').trim() && (
                        <div>
                          <div className="text-xs font-semibold text-amber-300/90 uppercase tracking-wide mb-1.5">
                            Berekening
                          </div>
                          <div className="whitespace-pre-line font-mono text-[13px] text-navy-100/95">
                            {q.calculationText}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : typingId ? (
                    <TypeWriter
                      text={fallback_text}
                      speed={16}
                      onDone={() => setTypingId(null)}
                    />
                  ) : (
                    <span className="whitespace-pre-line">{fallback_text}</span>
                  )}
                </div>
              </div>
            )
          })()}

          {/* Navigation buttons */}
          <div className="flex justify-between">
            <button
              onClick={() => {
                setCurrent(c => Math.max(0, c - 1))
                setShowFeedback(false)
                setTypingId(null)
              }}
              disabled={current === 0 || hasChecked}
              className="btn-ghost disabled:opacity-30"
            >
              <ChevronLeft size={16} /> Vorige
            </button>

            {hasChecked ? (
              <button onClick={handleNext} className="btn-primary">
                {isLast ? 'Resultaten bekijken' : 'Volgende vraag'} <ChevronRight size={16} />
              </button>
            ) : (
              <button
                onClick={handleCheck}
                disabled={
                  q.type === 'mcq'
                    ? !answers[q.id]
                    : !build_open_submitted()
                }
                className="btn-primary disabled:opacity-50"
              >
                Antwoord controleren <ChevronRight size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
