import { useEffect, useState } from 'react'
import { BookOpen, Lightbulb, Send, ExternalLink } from 'lucide-react'
import Navbar from '../components/Navbar'
import ChatMessageContent from '../components/ChatMessageContent'

type Question = { id: string; title: string; text: string }
type Exam = { id: string; title: string; year: string; questions: Question[] }

const token = () => localStorage.getItem('dsce_token') || ''
const headers = () => ({ Authorization: `Bearer ${token()}` })

export default function OldExams(): JSX.Element {
  const [exams, setExams] = useState<Exam[]>([])
  const [examId, setExamId] = useState('deel1')
  const [questionId, setQuestionId] = useState('1.1')
  const [pdfUrl, setPdfUrl] = useState('')
  const [attempt, setAttempt] = useState('')
  const [hint, setHint] = useState('')
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState<'hint' | 'feedback' | null>(null)
  const [error, setError] = useState('')
  const exam = exams.find(e => e.id === examId)
  const question = exam?.questions.find(q => q.id === questionId)

  useEffect(() => {
    fetch('/api/exams', { headers: headers() })
      .then(async r => { if (!r.ok) throw new Error('Tentamens konden niet worden geladen'); return r.json() })
      .then(setExams)
      .catch(e => setError(e.message))
  }, [])

  useEffect(() => {
    let url = ''
    fetch(`/api/exams/${examId}/pdf`, { headers: headers() })
      .then(async r => { if (!r.ok) throw new Error('PDF kon niet worden geladen'); return r.blob() })
      .then(blob => { url = URL.createObjectURL(blob); setPdfUrl(url) })
      .catch(e => setError(e.message))
    return () => { if (url) URL.revokeObjectURL(url); setPdfUrl('') }
  }, [examId])

  const chooseExam = (id: string) => {
    setExamId(id); setQuestionId('1.1'); setAttempt(''); setHint(''); setFeedback(''); setError('')
  }
  const chooseQuestion = (id: string) => {
    setQuestionId(id); setAttempt(''); setHint(''); setFeedback(''); setError('')
  }
  const askAton = async (mode: 'hint' | 'feedback') => {
    if (!question) return
    if (mode === 'feedback' && attempt.trim().length < 10) {
      setError('Schrijf eerst je eigen antwoord of aanpak op (minimaal 10 tekens).')
      return
    }
    setBusy(mode); setError('')
    try {
      const r = await fetch(`/api/exams/${examId}/questions/${encodeURIComponent(question.id)}/help`, {
        method: 'POST',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, attempt }),
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error || 'Aton kon niet antwoorden')
      if (mode === 'hint') setHint(data.output)
      else setFeedback(data.output)
    } catch (e) { setError(e instanceof Error ? e.message : 'Er ging iets mis') }
    finally { setBusy(null) }
  }

  return (
    <div className="min-h-screen bg-navy-900 text-navy-100">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 pt-24 pb-10">
        <div className="mb-6">
          <div className="flex items-center gap-2 text-gold text-sm font-semibold uppercase tracking-wider"><BookOpen size={18} /> Oude tentamens</div>
          <h1 className="text-3xl font-bold mt-2">Oefen met tentamenvragen</h1>
          <p className="text-navy-300 mt-2 max-w-3xl">Bekijk de originele opgave, probeer zelf een antwoord en vraag Aton om een hint. Na je poging kun je een AI-uitwerking bekijken. Er is geen officieel antwoordmodel bij deze tentamens.</p>
        </div>
        <div className="flex flex-wrap gap-2 mb-5" role="tablist" aria-label="Tentamendeel">
          {exams.map(e => <button key={e.id} type="button" role="tab" aria-selected={examId === e.id} onClick={() => chooseExam(e.id)} className={`px-4 py-2 rounded-lg border ${examId === e.id ? 'border-gold bg-gold/15 text-gold' : 'border-navy-600 hover:bg-navy-800'}`}>{e.title}</button>)}
        </div>
        {error && <div role="alert" className="mb-4 rounded-lg border border-red-500/40 bg-red-900/20 px-4 py-3 text-red-200">{error}</div>}
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          <section className="card min-w-0">
            <div className="flex justify-between items-center mb-3"><h2 className="font-semibold">Origineel tentamen</h2>{pdfUrl && <a href={pdfUrl} target="_blank" rel="noreferrer" className="text-gold text-sm flex items-center gap-1">Open PDF <ExternalLink size={14}/></a>}</div>
            {pdfUrl ? <iframe title={`Origineel ${exam?.title || 'tentamen'}`} src={pdfUrl} className="w-full h-[65vh] rounded border border-navy-700 bg-white" /> : <p className="text-navy-400">PDF laden…</p>}
            <p className="text-xs text-navy-400 mt-3">Controleer afbeeldingen, tabellen en grafieken altijd in de originele PDF.</p>
          </section>
          <section className="card min-w-0 space-y-4">
            <div><label htmlFor="exam-question" className="block text-sm font-semibold mb-2">Kies een vraag</label><select id="exam-question" value={questionId} onChange={e => chooseQuestion(e.target.value)} className="w-full rounded-lg bg-navy-950 border border-navy-600 px-3 py-2 text-navy-100">{exam?.questions.map(q => <option key={q.id} value={q.id}>{q.title}</option>)}</select></div>
            {question && <div className="rounded-lg bg-navy-950/60 border border-navy-700 p-4 max-h-80 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed"><h2 className="font-semibold text-gold mb-2">{question.title}</h2>{question.text}</div>}
            <div><label htmlFor="exam-attempt" className="block text-sm font-semibold mb-2">Mijn antwoord of aanpak</label><textarea id="exam-attempt" value={attempt} onChange={e => setAttempt(e.target.value)} rows={5} placeholder="Schrijf je keuze, berekening of eerste denkstappen op…" className="w-full rounded-lg bg-navy-950 border border-navy-600 px-3 py-2 text-navy-100" /></div>
            <div className="flex flex-wrap gap-2"><button type="button" disabled={!!busy || !question} onClick={() => askAton('hint')} className="btn-secondary flex items-center gap-2 disabled:opacity-50"><Lightbulb size={16}/> {busy === 'hint' ? 'Hint laden…' : 'Geef een hint'}</button><button type="button" disabled={!!busy || !question || attempt.trim().length < 10} onClick={() => askAton('feedback')} className="btn-primary flex items-center gap-2 disabled:opacity-50"><Send size={16}/> {busy === 'feedback' ? 'Uitwerking laden…' : 'Bekijk AI-uitwerking'}</button></div>
            {hint && <div className="rounded-lg border border-gold/30 bg-gold/5 p-4"><h3 className="font-semibold text-gold mb-2">Eerste hint</h3><ChatMessageContent content={hint}/></div>}
            {feedback && <div className="rounded-lg border border-navy-600 bg-navy-950/40 p-4"><h3 className="font-semibold text-gold mb-1">AI-uitwerking</h3><p className="text-xs text-navy-400 mb-3">Dit is geen officieel antwoordmodel. Controleer de redenering met je lesmateriaal.</p><ChatMessageContent content={feedback}/></div>}
          </section>
        </div>
      </main>
    </div>
  )
}
