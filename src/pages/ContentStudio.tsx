import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ChevronLeft,
  Plus,
  Trash2,
  Save,
  ExternalLink,
  Loader2,
  LayoutGrid,
  LineChart,
  Layers,
  ClipboardList,
  CheckCircle2,
  XCircle,
  Lightbulb,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import type { BoxplotRow, Module, Question, Quiz, RichFlashcard, ScatterPoint, VisualData, VisualKind } from '../types'
import { ModuleVisualRenderer } from '../components/ModuleVisualRenderer'
import { module_to_api_shape, safe_json_clone } from '../utils/moduleApiPayload'
import { empty_visual, get_module_visuals, normalize_visual } from '../utils/moduleVisual'
import { useLearningContent } from '../context/LearningContentContext'

type EditorTab = 'algemeen' | 'visualisatie' | 'flashcards' | 'oefentoets'

const EDITOR_TABS: { id: EditorTab; label: string; Icon: typeof LayoutGrid }[] = [
  { id: 'algemeen', label: 'Algemeen', Icon: LayoutGrid },
  { id: 'visualisatie', label: 'Grafiek', Icon: LineChart },
  { id: 'flashcards', label: 'Flashcards', Icon: Layers },
  { id: 'oefentoets', label: 'Oefentoets', Icon: ClipboardList },
]

const ICON_CHOICES = [
  { value: 'BarChart2', label: 'Staafdiagram' },
  { value: 'Dices', label: 'Kans / dobbelstenen' },
  { value: 'TrendingUp', label: 'Trend / groei' },
  { value: 'FlaskConical', label: 'Experiment / toets' },
] as const

const CARD_THEMES = [
  { label: 'Goud', colorClass: 'text-gold border-gold/30 bg-gold/10', accentColor: '#d4af37' },
  { label: 'Blauw', colorClass: 'text-blue-400 border-blue-400/30 bg-blue-400/10', accentColor: '#60a5fa' },
  { label: 'Groen', colorClass: 'text-emerald-400 border-emerald-400/30 bg-emerald-400/10', accentColor: '#34d399' },
  { label: 'Paars', colorClass: 'text-purple-400 border-purple-400/30 bg-purple-400/10', accentColor: '#c084fc' },
] as const

const DIFF_OPTIONS: Module['difficulty'][] = ['beginner', 'intermediate', 'advanced']
const DIFFICULTY_LABELS: Record<Module['difficulty'], string> = {
  beginner: 'Beginner',
  intermediate: 'Gevorderd',
  advanced: 'Expert',
}

function empty_question(i: number): Question {
  return {
    id: `q${i}`,
    type: 'mcq',
    question: '',
    options: ['', '', '', ''],
    correct: 0,
    explanation: '',
    wrongExplanation: '',
  }
}

const VISUAL_KIND_CHOICES: { id: VisualKind; label: string; hint: string }[] = [
  { id: 'bar', label: 'Staafdiagram', hint: 'Frequenties of waarden per categorie' },
  { id: 'line', label: 'Lijndiagram', hint: 'Trend of opeenvolgende waarden per categorie' },
  { id: 'pie', label: 'Cirkeldiagram', hint: 'Verhoudingen (segmentgrootte = waarde)' },
  { id: 'scatter', label: 'Spreidingsdiagram', hint: 'Punten (x, y), korrelaties' },
  { id: 'boxplot', label: 'Boxplot', hint: 'Mediaan, kwartielen en spreiding per groep' },
]

function snapshot_drafts (module: Partial<Module>, quiz: Partial<Quiz>): string {
  return JSON.stringify({ module: module_to_api_shape(module), quiz: safe_json_clone(quiz) })
}

function migrate_open_questions_for_editor(quiz: Quiz): Quiz {
  return {
    ...quiz,
    questions: quiz.questions.map(quest => {
      if (quest.type !== 'open') return quest
      const has_split =
        (quest.answerText || '').trim().length > 0 ||
        (quest.calculationText || '').trim().length > 0
      const ex = (quest.explanation || '').trim()
      if (!has_split && ex) {
        return { ...quest, answerText: quest.explanation, explanation: '' }
      }
      return quest
    }),
  }
}

function theme_select_value(m: Partial<Module>): string {
  const hit = CARD_THEMES.find(
    t => t.colorClass === m.colorClass && t.accentColor === m.accentColor
  )
  return hit ? hit.label : 'eigen'
}

function empty_question_from_index(n: number): Question {
  return {
    id: `q${n + 1}`,
    type: 'open',
    question: '',
    explanation: '',
    correctAnswer: '',
    answerText: '',
    calculationText: '',
  }
}

export default function ContentStudio(): JSX.Element {
  const { moduleId } = useParams<{ moduleId: string }>()
  if (moduleId) return <ModuleEditor moduleId={moduleId} />
  return <ModuleList />
}

function ModuleList(): JSX.Element {
  const navigate = useNavigate()
  const { custom_modules_only, loading, refresh_catalog } = useLearningContent()
  const [creating, set_creating] = useState(false)

  const handle_create = async () => {
    const token = localStorage.getItem('dsce_token')
    if (!token) return
    set_creating(true)
    try {
      const res = await fetch('/api/content/modules', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      })
      if (!res.ok) return
      const data = await res.json()
      await refresh_catalog()
      navigate(`/content/${data.module.id}`)
    } finally {
      set_creating(false)
    }
  }

  const handle_delete = async (id: string) => {
    if (!confirm('Deze module en oefentoets verwijderen?')) return
    const token = localStorage.getItem('dsce_token')
    if (!token) return
    const res = await fetch(`/api/content/modules/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (res.ok) void refresh_catalog()
  }

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 pt-24 pb-12">
        <Link to="/dashboard" className="flex items-center gap-1 text-navy-400 hover:text-navy-200 mb-6">
          <ChevronLeft size={16} /> Dashboard
        </Link>

        <div className="flex items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-navy-50">Modules beheren</h1>
            <p className="text-sm text-navy-400 mt-1">
              Maak modules aan, werk ze bij in stappen en bekijk het resultaat zoals leerlingen het zien.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handle_create()}
            disabled={creating}
            className="btn-primary flex items-center gap-2 shrink-0"
          >
            {creating ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
            Nieuwe module
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-16 text-navy-400">
            <Loader2 className="animate-spin" size={28} />
          </div>
        ) : custom_modules_only.length === 0 ? (
          <div className="card text-center py-12 text-navy-400">
            Nog geen modules. Klik op &quot;Nieuwe module&quot; om te beginnen.
          </div>
        ) : (
          <div className="space-y-3">
            {custom_modules_only.map(m => (
              <div
                key={m.id}
                className="card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
              >
                <div>
                  <div className="font-semibold text-navy-50">{m.title}</div>
                  {m.subtitle?.trim() ? (
                    <div className="text-xs text-gold/85 mt-0.5 line-clamp-1">{m.subtitle.trim()}</div>
                  ) : null}
                  <div className="text-xs text-navy-400 line-clamp-2">{m.description || 'Geen beschrijving'}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to={`/module/${m.id}`} className="btn-ghost text-xs py-1.5 flex items-center gap-1">
                    <ExternalLink size={14} /> Naar module
                  </Link>
                  <Link to={`/content/${m.id}`} className="btn-secondary text-xs py-1.5">
                    Bewerken
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handle_delete(m.id)}
                    className="btn-ghost text-xs py-1.5 text-red-400 hover:text-red-300 flex items-center gap-1"
                  >
                    <Trash2 size={14} /> Verwijderen
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function ModuleEditor({ moduleId }: { moduleId: string }): JSX.Element {
  const { refresh_catalog } = useLearningContent()
  const [loading, set_loading] = useState(true)
  const [saving, set_saving] = useState(false)
  const [save_ok, set_save_ok] = useState(false)
  const [tab, set_tab] = useState<EditorTab>('algemeen')
  const [draft_module, set_draft_module] = useState<Partial<Module> | null>(null)
  const [draft_quiz, set_draft_quiz] = useState<Partial<Quiz> | null>(null)
  const [load_error, set_load_error] = useState<string | null>(null)
  const [baseline_snap, set_baseline_snap] = useState<string | null>(null)
  const [save_error, set_save_error] = useState<string | null>(null)
  const [active_visual_index, set_active_visual_index] = useState(0)

  useEffect(() => {
    set_active_visual_index(0)
  }, [moduleId])

  const visual_count = draft_module ? get_module_visuals(draft_module).length : 0
  useEffect(() => {
    if (visual_count === 0) set_active_visual_index(0)
    else if (active_visual_index >= visual_count) set_active_visual_index(visual_count - 1)
  }, [visual_count, active_visual_index])

  useEffect(() => {
    const token = localStorage.getItem('dsce_token')
    if (!token) return
    set_loading(true)
    set_load_error(null)
    set_tab('algemeen')
    fetch(`/api/content/modules/${moduleId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(res => {
        if (!res.ok) throw new Error('Kon module niet laden')
        return res.json()
      })
      .then((data: { module: Module; quiz: Quiz }) => {
        const quiz_m = migrate_open_questions_for_editor(data.quiz)
        const list = get_module_visuals(data.module)
        const m: Partial<Module> = {
          ...data.module,
          visuals: list,
          visual: list[0],
        }
        set_draft_module(m)
        set_draft_quiz(quiz_m)
        set_baseline_snap(snapshot_drafts(m, quiz_m))
        set_save_error(null)
      })
      .catch(() => set_load_error('Module niet gevonden of geen toegang.'))
      .finally(() => set_loading(false))
  }, [moduleId])

  const is_dirty =
    draft_module != null &&
    draft_quiz != null &&
    baseline_snap != null &&
    snapshot_drafts(draft_module, draft_quiz) !== baseline_snap

  useEffect(() => {
    if (!is_dirty) return
    const on_before_unload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', on_before_unload)
    return () => window.removeEventListener('beforeunload', on_before_unload)
  }, [is_dirty])

  const save = async () => {
    if (!draft_module || !draft_quiz) {
      set_save_error('Module of oefentoets ontbreekt in de editor.')
      return
    }
    const token = localStorage.getItem('dsce_token')
    if (!token) {
      set_save_error('Niet ingelogd of sessie verlopen. Log opnieuw in.')
      return
    }
    set_saving(true)
    set_save_ok(false)
    set_save_error(null)
    const api_shape = module_to_api_shape(draft_module)
    console.log('[save] draft_module.visuals', draft_module.visuals)
    console.log('[save] api_shape.visuals', api_shape.visuals)
    let body: string
    try {
      body = JSON.stringify({ module: api_shape, quiz: safe_json_clone(draft_quiz) })
    } catch {
      set_save_error('Gegevens konden niet klaar worden gezet (controleer invoer).')
      set_saving(false)
      return
    }
    try {
      const res = await fetch(`/api/content/modules/${moduleId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body,
      })
      if (!res.ok) {
        let msg = `Opslaan mislukt (${res.status})`
        try {
          const err_body = (await res.json()) as { error?: string }
          if (err_body.error) msg = err_body.error
        } catch {
          /* body geen json */
        }
        set_save_error(msg)
        return
      }
      const saved = (await res.json()) as { module: Module; quiz: Quiz }
      console.log('[save] server response module.visuals', saved.module.visuals)
      const quiz_m = migrate_open_questions_for_editor(saved.quiz)
      const list = get_module_visuals(saved.module)
      console.log('[save] list after get_module_visuals', list)
      const m: Partial<Module> = {
        ...saved.module,
        visuals: list,
        visual: list[0],
      }
      set_draft_module(m)
      set_draft_quiz(quiz_m)
      set_baseline_snap(snapshot_drafts(m, quiz_m))
      await refresh_catalog()
      set_save_ok(true)
      window.setTimeout(() => set_save_ok(false), 2500)
    } catch {
      set_save_error('Geen verbinding met de server.')
    } finally {
      set_saving(false)
    }
  }

  const apply_card_theme = (label: string) => {
    if (label === 'eigen') return
    const t = CARD_THEMES.find(x => x.label === label)
    if (!t) return
    set_draft_module(prev => {
      if (!prev) return prev
      return { ...prev, colorClass: t.colorClass, accentColor: t.accentColor }
    })
  }

  const set_visual = (next: VisualData | undefined) => {
    set_draft_module(prev => {
      if (!prev) return prev
      if (next == null) {
        return { ...prev, visual: undefined, visuals: [] }
      }
      return { ...prev, visuals: [next], visual: next }
    })
    if (next != null) set_active_visual_index(0)
  }

  const add_another_visual = () => {
    const v = empty_visual('bar')
    set_draft_module(prev => {
      if (!prev) return prev
      const list = [...get_module_visuals(prev), v]
      const newIndex = list.length - 1
      queueMicrotask(() => {
        set_active_visual_index(newIndex)
      })
      return { ...prev, visuals: list, visual: list[0] }
    })
  }

  const remove_current_visual = () => {
    if (!confirm('Deze grafiek verwijderen?')) return
    set_draft_module(prev => {
      if (!prev) return prev
      const list = get_module_visuals(prev)
      if (list.length === 0) return prev
      const next = list.filter((_, j) => j !== active_visual_index)
      return { ...prev, visuals: next, visual: next[0] }
    })
  }

  const current_visual = (): VisualData | null => {
    if (!draft_module) return null
    const list = get_module_visuals(draft_module)
    if (list.length === 0) return null
    const idx = Math.min(Math.max(0, active_visual_index), list.length - 1)
    const v = list[idx]
    return (normalize_visual(v) ?? (v as VisualData)) as VisualData
  }

  const patch_visual = (patch: Record<string, unknown>) => {
    if (!draft_module) return
    set_draft_module((prev) => {
      if (!prev) return prev
      const list = get_module_visuals(prev).map((v) => ({ ...v } as VisualData))
      if (list.length === 0) {
        const first = { ...empty_visual('bar'), ...patch } as VisualData
        return { ...prev, visuals: [first], visual: first }
      }
      const idx = Math.min(Math.max(0, active_visual_index), list.length - 1)
      const base = list[idx]
      list[idx] = { ...base, ...patch } as VisualData
      return { ...prev, visuals: list, visual: list[0] }
    })
  }

  const change_visual_kind = (kind: VisualKind) => {
    if (!draft_module) return
    set_draft_module((prev) => {
      if (!prev) return prev
      const list = get_module_visuals(prev).map((v) => JSON.parse(JSON.stringify(v)) as VisualData)
      if (list.length === 0) {
        const nv = empty_visual(kind)
        return { ...prev, visuals: [nv], visual: nv }
      }
      const idx = Math.min(Math.max(0, active_visual_index), list.length - 1)
      const t = list[idx]
      const next = empty_visual(kind)
      if (t) {
        next.title = t.title
        next.description = t.description
        next.insights = t.insights?.length ? [...t.insights] : ['']
        if ((t.kind === 'bar' || t.kind === 'line' || t.kind === 'pie') && (next.kind === 'bar' || next.kind === 'line' || next.kind === 'pie')) {
          next.chartData = t.chartData.map((r) => ({ ...r }))
        }
      }
      list[idx] = next
      return { ...prev, visuals: list, visual: list[0] }
    })
  }

  const add_chart_row = () => {
    const base = current_visual() || empty_visual('bar')
    if (base.kind !== 'bar' && base.kind !== 'line' && base.kind !== 'pie') return
    patch_visual({ chartData: [...base.chartData, { label: '', count: 0 }] })
  }

  const update_chart_row = (i: number, label: string, count: number) => {
    const base = current_visual() || empty_visual('bar')
    if (base.kind !== 'bar' && base.kind !== 'line' && base.kind !== 'pie') return
    const chartData = [...base.chartData]
    chartData[i] = { label, count: Number.isFinite(count) ? count : 0 }
    patch_visual({ chartData })
  }

  const remove_chart_row = (i: number) => {
    const base = current_visual() || empty_visual('bar')
    if (base.kind !== 'bar' && base.kind !== 'line' && base.kind !== 'pie') return
    const chartData = base.chartData.filter((_, j) => j !== i)
    patch_visual({ chartData: chartData.length ? chartData : [{ label: '', count: 0 }] })
  }

  const add_insight = () => {
    const base = current_visual() || empty_visual('bar')
    patch_visual({ insights: [...(base.insights || []), ''] })
  }

  const update_insight = (i: number, value: string) => {
    const base = current_visual() || empty_visual('bar')
    const insights = [...(base.insights || [])]
    insights[i] = value
    patch_visual({ insights })
  }

  const remove_insight = (i: number) => {
    const base = current_visual() || empty_visual('bar')
    const insights = (base.insights || []).filter((_, j) => j !== i)
    patch_visual({ insights: insights.length ? insights : [''] })
  }

  const add_scatter_point = () => {
    const b = current_visual() || empty_visual('scatter')
    if (b.kind !== 'scatter') return
    patch_visual({ points: [...b.points, { x: 0, y: 0, label: '' }] })
  }

  const update_scatter_point = (i: number, patch: Partial<ScatterPoint>) => {
    const b = current_visual() || empty_visual('scatter')
    if (b.kind !== 'scatter') return
    const points = b.points.map((p, j) => (j === i ? { ...p, ...patch } : p))
    patch_visual({ points })
  }

  const remove_scatter_point = (i: number) => {
    const b = current_visual() || empty_visual('scatter')
    if (b.kind !== 'scatter') return
    const points = b.points.filter((_, j) => j !== i)
    patch_visual({ points: points.length ? points : [{ x: 0, y: 0 }] })
  }

  const add_boxplot_row = () => {
    const b = current_visual() || empty_visual('boxplot')
    if (b.kind !== 'boxplot') return
    const row: BoxplotRow = { label: '', min: 0, q1: 1, median: 2, q3: 3, max: 4 }
    patch_visual({ boxes: [...b.boxes, row] })
  }

  const update_boxplot_row = (i: number, patch: Partial<BoxplotRow>) => {
    const b = current_visual() || empty_visual('boxplot')
    if (b.kind !== 'boxplot') return
    const boxes = b.boxes.map((row, j) => (j === i ? { ...row, ...patch } : row))
    patch_visual({ boxes })
  }

  const remove_boxplot_row = (i: number) => {
    const b = current_visual() || empty_visual('boxplot')
    if (b.kind !== 'boxplot') return
    const boxes = b.boxes.filter((_, j) => j !== i)
    if (boxes.length === 0) {
      const row: BoxplotRow = { label: '', min: 0, q1: 1, median: 2, q3: 3, max: 4 }
      patch_visual({ boxes: [row] })
    } else {
      patch_visual({ boxes })
    }
  }

  const add_ref_line = () => {
    const b = current_visual() || empty_visual('bar')
    if (b.kind !== 'bar') return
    const referenceLines = [...(b.referenceLines || []), { atLabel: '', color: '#ef4444', label: '' }]
    patch_visual({ referenceLines })
  }

  const update_ref_line = (i: number, field: 'atLabel' | 'color' | 'label', value: string) => {
    const b = current_visual() || empty_visual('bar')
    if (b.kind !== 'bar') return
    const referenceLines = (b.referenceLines || []).map((r, j) => (j === i ? { ...r, [field]: value } : r))
    patch_visual({ referenceLines })
  }

  const remove_ref_line = (i: number) => {
    const b = current_visual() || empty_visual('bar')
    if (b.kind !== 'bar') return
    const referenceLines = (b.referenceLines || []).filter((_, j) => j !== i)
    patch_visual({ referenceLines: referenceLines.length ? referenceLines : undefined })
  }

  const update_flashcard = (index: number, field: 'front' | 'back', value: string) => {
    set_draft_module(prev => {
      if (!prev) return prev
      const fc = [...(prev.flashcards || [])] as RichFlashcard[]
      if (!fc[index]) fc[index] = { front: '', back: '' }
      fc[index] = { ...fc[index], [field]: value }
      return { ...prev, flashcards: fc }
    })
  }

  const add_flashcard = () => {
    set_draft_module(prev => {
      if (!prev) return prev
      const fc = [...(prev.flashcards || []), { front: '', back: '' }]
      return { ...prev, flashcards: fc }
    })
  }

  const remove_flashcard = (index: number) => {
    set_draft_module(prev => {
      if (!prev) return prev
      const fc = [...(prev.flashcards || [])]
      fc.splice(index, 1)
      return { ...prev, flashcards: fc }
    })
  }

  const update_question = (index: number, patch: Partial<Question>) => {
    set_draft_quiz(prev => {
      if (!prev) return prev
      const qs = [...(prev.questions || [])]
      qs[index] = { ...qs[index], ...patch } as Question
      return { ...prev, questions: qs }
    })
  }

  const add_question = (type: 'mcq' | 'open') => {
    set_draft_quiz(prev => {
      if (!prev) return prev
      const qs = [...(prev.questions || [])]
      const n = qs.length
      if (type === 'mcq') {
        qs.push(empty_question(n + 1))
      } else {
        qs.push(empty_question_from_index(n))
      }
      return { ...prev, questions: qs }
    })
  }

  const remove_question = (index: number) => {
    set_draft_quiz(prev => {
      if (!prev) return prev
      const qs = [...(prev.questions || [])]
      qs.splice(index, 1)
      return { ...prev, questions: qs }
    })
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="animate-spin text-navy-400" size={32} />
      </div>
    )
  }

  if (load_error || !draft_module || !draft_quiz) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="max-w-lg mx-auto px-4 pt-24 text-center">
          <p className="text-navy-400 mb-4">{load_error || 'Fout'}</p>
          <Link to="/content" className="btn-secondary">
            Terug naar overzicht
          </Link>
        </div>
      </div>
    )
  }

  const flashcards = draft_module.flashcards || []
  const visual = current_visual()
  const has_visual = draft_module ? get_module_visuals(draft_module).length > 0 : false

  return (
    <div className="min-h-screen pb-28">
      <Navbar />
      <div className="max-w-3xl mx-auto px-4 pt-24 space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Link to="/content" className="flex items-center gap-1 text-navy-400 hover:text-navy-200 text-sm">
              <ChevronLeft size={16} /> Alle modules
            </Link>
            <h1 className="text-xl font-bold text-navy-50 mt-2 leading-snug">
              {draft_module.title?.trim() || 'Naamloze module'}
            </h1>
            <p className="text-xs text-navy-500 mt-1">
              Werk per tab bij. Vergeet niet op te slaan voordat je weggaat.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {save_ok && (
              <span className="text-xs text-emerald-400 px-2 py-1 rounded-md bg-emerald-400/10">Opgeslagen</span>
            )}
            {is_dirty && !save_ok && (
              <span className="text-xs text-amber-400/90 px-2 py-1 rounded-md bg-amber-400/10">Niet opgeslagen</span>
            )}
            <Link to={`/module/${moduleId}`} className="btn-ghost text-sm py-1.5 flex items-center gap-1">
              <ExternalLink size={14} /> Voorbeeld
            </Link>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving || !is_dirty}
              className="btn-primary text-sm py-1.5 flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Opslaan
            </button>
          </div>
        </div>

        {save_error && (
          <div
            role="alert"
            className="text-sm text-red-200 bg-red-500/10 border border-red-500/35 rounded-lg px-3 py-2"
          >
            {save_error}
          </div>
        )}

        <div className="flex flex-wrap gap-2 p-1 rounded-xl bg-navy-900/80 border border-navy-700">
          {EDITOR_TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => set_tab(id)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === id
                  ? 'bg-navy-700 text-navy-50 shadow-sm'
                  : 'text-navy-400 hover:text-navy-200 hover:bg-navy-800/80'
              }`}
            >
              <Icon size={16} className="opacity-80 shrink-0" />
              {label}
            </button>
          ))}
        </div>

        {tab === 'algemeen' && (
          <div className="card space-y-4">
            <h2 className="text-lg font-semibold text-navy-50">Tekst en weergave</h2>
            <label className="block">
              <span className="text-xs text-navy-400">Titel</span>
              <input
                className="input w-full mt-1"
                value={draft_module.title || ''}
                onChange={e =>
                  set_draft_module(prev => (prev == null ? prev : { ...prev, title: e.target.value }))
                }
              />
            </label>
            <label className="block">
              <span className="text-xs text-navy-400">Ondertitel</span>
              <p className="text-[11px] text-navy-500 mt-0.5 mb-1">
                Korte regel onder de titel op het dashboard en op de modulepagina (optioneel).
              </p>
              <input
                className="input w-full mt-1"
                value={draft_module.subtitle || ''}
                onChange={e =>
                  set_draft_module(prev => (prev == null ? prev : { ...prev, subtitle: e.target.value }))
                }
                placeholder="Bijv. thema of leerdoel in één zin"
              />
            </label>
            <label className="block">
              <span className="text-xs text-navy-400">Korte beschrijving</span>
              <textarea
                className="input w-full mt-1 min-h-[80px]"
                value={draft_module.description || ''}
                onChange={e =>
                  set_draft_module(prev =>
                    prev == null ? prev : { ...prev, description: e.target.value }
                  )
                }
                placeholder="Zichtbaar op het dashboard bij de modulekaart"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs text-navy-400">Niveau</span>
                <select
                  className="input w-full mt-1"
                  value={draft_module.difficulty || 'beginner'}
                  onChange={e =>
                    set_draft_module(prev =>
                      prev == null
                        ? prev
                        : { ...prev, difficulty: e.target.value as Module['difficulty'] }
                    )
                  }
                >
                  {DIFF_OPTIONS.map(d => (
                    <option key={d} value={d}>
                      {DIFFICULTY_LABELS[d]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-navy-400">Studietijd (minuten)</span>
                <input
                  type="number"
                  min={5}
                  max={600}
                  className="input w-full mt-1"
                  value={draft_module.estimatedTime ?? 30}
                  onChange={e =>
                    set_draft_module(prev =>
                      prev == null
                        ? prev
                        : { ...prev, estimatedTime: Number(e.target.value) || 30 }
                    )
                  }
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs text-navy-400">Kleurstelling (dashboardkaart)</span>
                <select
                  className="input w-full mt-1"
                  value={theme_select_value(draft_module)}
                  onChange={e => apply_card_theme(e.target.value)}
                >
                  {CARD_THEMES.map(t => (
                    <option key={t.label} value={t.label}>
                      {t.label}
                    </option>
                  ))}
                  <option value="eigen">Zelf gekozen accent (hieronder)</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-navy-400">Icoon</span>
                <select
                  className="input w-full mt-1"
                  value={draft_module.icon || 'BarChart2'}
                  onChange={e =>
                    set_draft_module(prev => (prev == null ? prev : { ...prev, icon: e.target.value }))
                  }
                >
                  {ICON_CHOICES.map(ic => (
                    <option key={ic.value} value={ic.value}>
                      {ic.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-xs text-navy-400">Accentkleur (o.a. knoppen en accenten)</span>
              <input
                type="color"
                className="h-10 w-full max-w-[8rem] mt-1 rounded border border-navy-600 bg-navy-900 cursor-pointer"
                value={draft_module.accentColor || '#d4af37'}
                onChange={e =>
                  set_draft_module(prev =>
                    prev == null ? prev : { ...prev, accentColor: e.target.value }
                  )
                }
              />
            </label>
            <label className="block">
              <span className="text-xs text-navy-400">Samenvatting voor de leer-tab</span>
              <p className="text-[11px] text-navy-500 mt-0.5 mb-1">
                Markdown werkt (koppen, lijsten, vet). Controleer het resultaat via &quot;Voorbeeld&quot;.
              </p>
              <textarea
                className="input w-full mt-1 min-h-[160px] font-mono text-sm leading-relaxed"
                value={draft_module.summary || ''}
                onChange={e =>
                  set_draft_module(prev =>
                    prev == null ? prev : { ...prev, summary: e.target.value }
                  )
                }
              />
            </label>
          </div>
        )}

        {tab === 'visualisatie' && (
          <div className="card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-navy-50">Grafieken op de visualisatie-tab</h2>
                <p className="text-xs text-navy-500 mt-1 max-w-xl">
                  Voeg meerdere grafieken toe; kies bovenin welke je bewerkt. Onderaan zie je een voorbeeld per grafiek.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {has_visual && (
                  <>
                    <button
                      type="button"
                      onClick={add_another_visual}
                      className="btn-secondary text-sm py-1.5 flex items-center gap-1"
                    >
                      <Plus size={14} /> Nog een grafiek
                    </button>
                    <button
                      type="button"
                      onClick={remove_current_visual}
                      className="btn-ghost text-xs text-red-400 hover:text-red-300 py-1.5"
                    >
                      Deze grafiek verwijderen
                    </button>
                  </>
                )}
                {!has_visual && (
                <button
                  type="button"
                  onClick={() => set_visual(empty_visual('bar'))}
                  className="btn-secondary text-sm py-1.5 flex items-center gap-1"
                >
                  <Plus size={14} /> Grafiek toevoegen
                </button>
                )}
              </div>
            </div>
            {has_visual && draft_module && (
              <div className="flex flex-wrap gap-1.5">
                {get_module_visuals(draft_module).map((vis, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => set_active_visual_index(i)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors max-w-[200px] truncate ${
                      active_visual_index === i
                        ? 'border-gold bg-gold/15 text-gold'
                        : 'border-navy-600 text-navy-400 hover:border-navy-500'
                    }`}
                    title={vis.title?.trim() || `Grafiek ${i + 1}`}
                  >
                    {i + 1}. {vis.title?.trim() || 'Naamloos'}
                  </button>
                ))}
              </div>
            )}

            {!has_visual || !visual ? (
              <p className="text-sm text-navy-500">
                Geen grafiek: leerlingen zien alleen samenvatting en flashcards op de modulepagina.
              </p>
            ) : (
              <>
                <label className="block">
                  <span className="text-xs text-navy-400">Titel boven de grafiek</span>
                  <input
                    className="input w-full mt-1"
                    value={visual.title}
                    onChange={e => patch_visual({ title: e.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-navy-400">Korte toelichting</span>
                  <textarea
                    className="input w-full mt-1 min-h-[64px]"
                    value={visual.description}
                    onChange={e => patch_visual({ description: e.target.value })}
                  />
                </label>
                <div>
                  <span className="text-xs text-navy-400">Grafiektype</span>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    {VISUAL_KIND_CHOICES.map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => change_visual_kind(opt.id)}
                        className={`text-left px-3 py-2 rounded-lg text-sm border transition-colors ${
                          visual.kind === opt.id
                            ? 'border-gold bg-gold/10 text-gold'
                            : 'border-navy-600 text-navy-300 hover:border-navy-500'
                        }`}
                      >
                        <span className="font-medium">{opt.label}</span>
                        <span className="block text-[10px] text-navy-500 font-normal leading-snug mt-0.5">
                          {opt.hint}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {(visual.kind === 'bar' || visual.kind === 'line' || visual.kind === 'pie') && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-navy-400">
                      {visual.kind === 'pie'
                        ? 'Segmenten (label en waarde; alleen waarden &gt; 0 worden getoond)'
                        : visual.kind === 'line'
                          ? 'Lijn (categorie en waarde op y)'
                          : 'Staven (label en waarde, bijv. frequentie)'}
                    </span>
                    <button type="button" onClick={add_chart_row} className="btn-secondary text-xs py-1 flex items-center gap-1">
                      <Plus size={14} /> Rij
                    </button>
                  </div>
                  <div className="space-y-2">
                    {visual.chartData.map((row, i) => (
                      <div key={i} className="flex flex-wrap gap-2 items-center">
                        <input
                          className="input flex-1 min-w-[120px] text-sm"
                          placeholder="Label (X-as, bijv. cijfer 6)"
                          value={row.label}
                          onChange={e => update_chart_row(i, e.target.value, row.count)}
                        />
                        <input
                          type="number"
                          step="any"
                          className="input w-24 text-sm"
                          value={Number.isFinite(row.count) ? row.count : 0}
                          onChange={e => update_chart_row(i, row.label, parseFloat(e.target.value) || 0)}
                        />
                        <button
                          type="button"
                          onClick={() => remove_chart_row(i)}
                          className="text-red-400 hover:text-red-300 p-2"
                          aria-label="Rij verwijderen"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                  {visual.kind === 'bar' && (
                  <div className="mt-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs text-navy-400">Optioneel: referentielijnen (zelfde label als een staaf)</span>
                      <button type="button" onClick={add_ref_line} className="btn-secondary text-xs py-1">
                        Lijn
                      </button>
                    </div>
                    <div className="space-y-2">
                      {(visual.referenceLines || []).map((rl, i) => {
                        const at = rl.atLabel.trim()
                        const lines_up =
                          at.length > 0 &&
                          visual.chartData.some((row) => String(row.label).trim() === at)
                        return (
                        <div key={i} className="space-y-1">
                          <div className="flex flex-wrap gap-2 items-center">
                            <input
                              className="input w-24 text-sm"
                              placeholder="Zelfde als staaf"
                              value={rl.atLabel}
                              onChange={e => update_ref_line(i, 'atLabel', e.target.value)}
                            />
                            <input
                              type="color"
                              className="h-8 w-12 rounded border border-navy-600 bg-navy-900"
                              value={rl.color}
                              onChange={e => update_ref_line(i, 'color', e.target.value)}
                            />
                            <input
                              className="input flex-1 min-w-[100px] text-sm"
                              placeholder="Onderschrift (optioneel)"
                              value={rl.label || ''}
                              onChange={e => update_ref_line(i, 'label', e.target.value)}
                            />
                            <button
                              type="button"
                              onClick={() => remove_ref_line(i)}
                              className="text-red-400 hover:text-red-300 p-2"
                              aria-label="Lijn verwijderen"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                          {!lines_up && at.length > 0 && (
                            <p className="text-xs text-amber-400/90 pl-0.5">
                              Geen staaf met label &quot;{at}&quot; — de lijn verschijnt niet in het voorbeeld. Gebruik exact hetzelfde label als bij Staven.
                            </p>
                          )}
                        </div>
                        )
                      })}
                    </div>
                  </div>
                  )}
                </div>
                )}

                {visual.kind === 'scatter' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-xs text-navy-400">X-as (label)</span>
                      <input
                        className="input w-full mt-1 text-sm"
                        value={visual.xAxisLabel || ''}
                        onChange={e => patch_visual({ xAxisLabel: e.target.value })}
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs text-navy-400">Y-as (label)</span>
                      <input
                        className="input w-full mt-1 text-sm"
                        value={visual.yAxisLabel || ''}
                        onChange={e => patch_visual({ yAxisLabel: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-navy-400">Punten (x, y, optionele naam)</span>
                    <button type="button" onClick={add_scatter_point} className="btn-secondary text-xs py-1 flex items-center gap-1">
                      <Plus size={14} /> Punt
                    </button>
                  </div>
                  <div className="space-y-2">
                    {visual.points.map((p, i) => (
                      <div key={i} className="flex flex-wrap gap-2 items-center">
                        <input
                          type="number"
                          step="any"
                          className="input w-24 text-sm"
                          placeholder="x"
                          value={p.x}
                          onChange={e => update_scatter_point(i, { x: parseFloat(e.target.value) || 0 })}
                        />
                        <input
                          type="number"
                          step="any"
                          className="input w-24 text-sm"
                          placeholder="y"
                          value={p.y}
                          onChange={e => update_scatter_point(i, { y: parseFloat(e.target.value) || 0 })}
                        />
                        <input
                          className="input flex-1 min-w-[100px] text-sm"
                          placeholder="Naam in tooltip"
                          value={p.label || ''}
                          onChange={e => update_scatter_point(i, { label: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => remove_scatter_point(i)}
                          className="text-red-400 hover:text-red-300 p-2"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
                )}

                {visual.kind === 'boxplot' && (
                <div className="space-y-3">
                  <label className="block">
                    <span className="text-xs text-navy-400">Y-as (label, optioneel)</span>
                    <input
                      className="input w-full mt-1 text-sm"
                      value={visual.yAxisLabel || ''}
                      onChange={e => patch_visual({ yAxisLabel: e.target.value })}
                    />
                  </label>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-navy-400">Groepen (min, Q1, mediaan, Q3, max)</span>
                    <button type="button" onClick={add_boxplot_row} className="btn-secondary text-xs py-1 flex items-center gap-1">
                      <Plus size={14} /> Groep
                    </button>
                  </div>
                  <div className="space-y-3">
                    {visual.boxes.map((b, i) => (
                      <div key={i} className="p-3 rounded-lg border border-navy-700 space-y-2 bg-navy-900/30">
                        <div className="flex justify-between items-center">
                          <input
                            className="input flex-1 text-sm"
                            placeholder="Label groep"
                            value={b.label}
                            onChange={e => update_boxplot_row(i, { label: e.target.value })}
                          />
                          <button
                            type="button"
                            onClick={() => remove_boxplot_row(i)}
                            className="text-red-400 hover:text-red-300 p-2 ml-2"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                          {(
                            [
                              ['min', b.min, 'min'],
                              ['Q1', b.q1, 'q1'],
                              ['med', b.median, 'median'],
                              ['Q3', b.q3, 'q3'],
                              ['max', b.max, 'max'],
                            ] as const
                          ).map(([lab, val, k]) => (
                            <label key={k} className="block">
                              <span className="text-navy-500">{lab}</span>
                              <input
                                type="number"
                                step="any"
                                className="input w-full mt-0.5 text-sm"
                                value={val}
                                onChange={e =>
                                  update_boxplot_row(i, { [k]: parseFloat(e.target.value) || 0 } as Partial<BoxplotRow>)
                                }
                              />
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                )}

                {visual && (
                <div className="p-4 rounded-xl border border-navy-600 bg-navy-900/50">
                  <div className="text-xs font-semibold text-gold mb-2">Voorbeeld (zoals op de module)</div>
                  <div className="h-64">
                    <ModuleVisualRenderer
                      visual={visual}
                      accentColor={draft_module.accentColor || '#d4af37'}
                    />
                  </div>
                  {visual.insights && visual.insights.length > 0 && (
                    <div className="space-y-2 mt-4 pt-4 border-t border-navy-600">
                      <div className="text-sm font-semibold text-navy-300">Inzichten</div>
                      {visual.insights.map((insight, i) => (
                        <div key={i} className="flex items-start gap-2.5 text-sm text-navy-200">
                          <span className="w-5 h-5 rounded-full bg-navy-700 flex items-center justify-center text-xs font-bold text-gold shrink-0 mt-0.5">
                            {i + 1}
                          </span>
                          <span>{insight}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-navy-400">Inzichten (genummerde lijst direct onder de grafiek)</span>
                    <button type="button" onClick={add_insight} className="btn-secondary text-xs py-1 flex items-center gap-1">
                      <Plus size={14} /> Punt
                    </button>
                  </div>
                  <div className="space-y-2">
                    {(visual.insights || ['']).map((line, i) => (
                      <div key={i} className="flex gap-2">
                        <input
                          className="input flex-1 text-sm"
                          value={line}
                          onChange={e => update_insight(i, e.target.value)}
                          placeholder={`Inzicht ${i + 1}`}
                        />
                        <button
                          type="button"
                          onClick={() => remove_insight(i)}
                          className="text-red-400 hover:text-red-300 p-2 shrink-0"
                          aria-label="Verwijderen"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'flashcards' && (
          <div className="card space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-navy-50">Flashcards</h2>
                <p className="text-xs text-navy-500 mt-1">Vraag op de voorkant, uitleg op de achterkant.</p>
              </div>
              <button type="button" onClick={add_flashcard} className="btn-secondary text-xs py-1.5 flex items-center gap-1">
                <Plus size={14} /> Kaart
              </button>
            </div>
            {flashcards.length === 0 ? (
              <p className="text-sm text-navy-500">Nog geen kaarten. Voeg er een toe om de leer-tab te vullen.</p>
            ) : (
              <div className="space-y-4">
                {flashcards.map((fc, i) => (
                  <div key={i} className="p-3 rounded-lg border border-navy-700 bg-navy-900/50 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-navy-500">Kaart {i + 1}</span>
                      <button
                        type="button"
                        onClick={() => remove_flashcard(i)}
                        className="text-red-400 hover:text-red-300 p-1"
                        aria-label="Verwijderen"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <input
                      className="input w-full text-sm"
                      placeholder="Voorkant (vraag of term)"
                      value={fc.front}
                      onChange={e => update_flashcard(i, 'front', e.target.value)}
                    />
                    <textarea
                      className="input w-full text-sm min-h-[88px]"
                      placeholder="Achterkant (antwoord of uitleg)"
                      value={fc.back}
                      onChange={e => update_flashcard(i, 'back', e.target.value)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'oefentoets' && (
          <div className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-navy-50">Oefentoets</h2>
                <p className="text-xs text-navy-500 mt-1">Meerkeuze of open vragen; uitleg helpt leerlingen na feedback.</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => add_question('mcq')}
                  className="btn-secondary text-xs py-1.5 flex items-center gap-1"
                >
                  <Plus size={14} /> Meerkeuze
                </button>
                <button
                  type="button"
                  onClick={() => add_question('open')}
                  className="btn-secondary text-xs py-1.5 flex items-center gap-1"
                >
                  <Plus size={14} /> Open vraag
                </button>
              </div>
            </div>
            <label className="block">
              <span className="text-xs text-navy-400">Titel van de toets</span>
              <input
                className="input w-full mt-1"
                value={draft_quiz.title || ''}
                onChange={e => set_draft_quiz({ ...draft_quiz, title: e.target.value })}
              />
            </label>

            {(draft_quiz.questions || []).length === 0 ? (
              <p className="text-sm text-navy-500">Nog geen vragen. Voeg meerkeuze- of open vragen toe.</p>
            ) : (
              (draft_quiz.questions || []).map((q, qi) => (
                <div key={`${q.id}-${qi}`} className="p-4 rounded-xl border border-navy-600 space-y-3">
                  <div className="flex justify-between items-start gap-2">
                    <span className="text-xs font-semibold text-gold">
                      Vraag {qi + 1}{' '}
                      <span className="text-navy-500 font-normal">
                        ({q.type === 'mcq' ? 'meerkeuze' : 'open'})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => remove_question(qi)}
                      className="text-red-400 hover:text-red-300 shrink-0"
                      aria-label="Vraag verwijderen"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <textarea
                    className="input w-full min-h-[56px] text-sm"
                    placeholder="Vraagtekst"
                    value={q.question}
                    onChange={e => update_question(qi, { question: e.target.value } as Partial<Question>)}
                  />
                  {q.type === 'mcq' && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(q.options || ['', '', '', '']).map((opt, oi) => (
                          <input
                            key={oi}
                            className="input text-sm"
                            placeholder={`Antwoord ${oi + 1}`}
                            value={opt}
                            onChange={e => {
                              const opts = [...(q.options || ['', '', '', ''])]
                              opts[oi] = e.target.value
                              update_question(qi, { options: opts } as Partial<Question>)
                            }}
                          />
                        ))}
                      </div>
                      <div className="rounded-md border border-navy-600 bg-navy-900/30 px-3 py-2">
                        <label className="flex flex-wrap items-center gap-2 text-sm text-navy-200">
                          <span className="font-medium text-navy-100">Juiste optie</span>
                          <select
                            className="input text-sm py-1.5 min-w-[8rem]"
                            value={q.correct ?? 0}
                            onChange={e =>
                              update_question(qi, { correct: Number(e.target.value) } as Partial<Question>)
                            }
                            aria-label="Welke antwoordoptie is correct"
                          >
                            {[0, 1, 2, 3].map(i => (
                              <option key={i} value={i}>
                                Optie {i + 1}
                              </option>
                            ))}
                          </select>
                        </label>
                        <p className="text-[11px] text-navy-500 mt-1.5">
                          De groene en rode tekstvakken hieronder horen bij goed vs. fout gekozen antwoord.
                        </p>
                      </div>
                    </>
                  )}
                  {q.type === 'mcq' && (
                    <div className="space-y-3 pt-1">
                      <div className="rounded-lg border border-emerald-500/45 bg-emerald-500/[0.07] p-3 space-y-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
                          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" aria-hidden />
                          <span>Als het antwoord <span className="text-emerald-100">goed</span> is</span>
                        </div>
                        <p className="text-[11px] text-emerald-200/70 leading-snug">
                          Tekst die de leerling ziet na een juiste keuze (uitleg waarom dit klopt).
                        </p>
                        <textarea
                          className="input w-full min-h-[72px] text-sm border-emerald-500/25 focus:border-emerald-400/50"
                          placeholder="Bv. rekenvoorbeeld of definitie…"
                          value={q.explanation}
                          onChange={e =>
                            update_question(qi, { explanation: e.target.value } as Partial<Question>)
                          }
                        />
                      </div>
                      <div className="rounded-lg border border-rose-500/45 bg-rose-500/[0.07] p-3 space-y-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-rose-200">
                          <XCircle size={18} className="text-rose-400 shrink-0" aria-hidden />
                          <span>Als het antwoord <span className="text-rose-100">fout</span> is</span>
                        </div>
                        <p className="text-[11px] text-rose-200/70 leading-snug">
                          Optioneel. Extra hint of uitleg als ze een andere optie kozen.
                        </p>
                        <textarea
                          className="input w-full min-h-[72px] text-sm border-rose-500/25 focus:border-rose-400/50"
                          placeholder="Bv. waarom dit antwoord niet klopt…"
                          value={q.wrongExplanation || ''}
                          onChange={e =>
                            update_question(qi, { wrongExplanation: e.target.value } as Partial<Question>)
                          }
                        />
                      </div>
                    </div>
                  )}
                  {q.type === 'open' && (
                    <div className="space-y-3 pt-1">
                      <div className="rounded-lg border border-gold/40 bg-gold/[0.07] p-3 space-y-2">
                        <span className="text-sm font-semibold text-gold">Goed antwoord (automatische controle)</span>
                        <p className="text-[11px] text-navy-300 leading-snug">
                          De leerling ziet dit niet. Het antwoord wordt goed gekeurd als hun tekst dit antwoord bevat
                          (of exact overeenkomt): bijv. <span className="text-navy-200">7</span>,{' '}
                          <span className="text-navy-200">22/52</span>, of een korte zin die in een langer antwoord
                          moet voorkomen.
                        </p>
                        <textarea
                          className="input w-full min-h-[56px] text-sm border-gold/30"
                          placeholder="Bv. 7, 22/52, 16%, of een kernzin…"
                          value={q.correctAnswer ?? ''}
                          onChange={e =>
                            update_question(qi, { correctAnswer: e.target.value } as Partial<Question>)
                          }
                        />
                      </div>
                      <div className="rounded-lg border border-sky-500/40 bg-sky-500/[0.06] p-3 space-y-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-sky-200">
                          <Lightbulb size={18} className="text-sky-400 shrink-0" aria-hidden />
                          Antwoord (tekst)
                        </div>
                        <p className="text-[11px] text-sky-200/70 leading-snug">
                          Wat de leerling na controle als antwoord ziet: definitie, conclusie of korte uitleg in woorden.
                        </p>
                        <textarea
                          className="input w-full min-h-[72px] text-sm border-sky-500/25 focus:border-sky-400/50"
                          placeholder="Bv. De mediaan is 7."
                          value={q.answerText ?? ''}
                          onChange={e =>
                            update_question(qi, { answerText: e.target.value } as Partial<Question>)
                          }
                        />
                      </div>
                      <div className="rounded-lg border border-amber-500/35 bg-amber-500/[0.06] p-3 space-y-2">
                        <span className="text-sm font-semibold text-amber-200">Berekening</span>
                        <p className="text-[11px] text-amber-200/70 leading-snug">
                          Uitwerking, formules en tussenstappen (leerling ziet dit apart onder het antwoord).
                        </p>
                        <textarea
                          className="input w-full min-h-[100px] text-sm font-mono leading-relaxed border-amber-500/25 focus:border-amber-400/50"
                          placeholder={'Bv. sorteer: [1,3,5,7,8,9,12] → middelste = 7'}
                          value={q.calculationText ?? ''}
                          onChange={e =>
                            update_question(qi, { calculationText: e.target.value } as Partial<Question>)
                          }
                        />
                      </div>
                      <div className="rounded-lg border border-rose-500/35 bg-rose-500/[0.05] p-3 space-y-2">
                        <span className="text-sm font-semibold text-rose-200">Hint bij fout antwoord</span>
                        <p className="text-[11px] text-rose-200/70 leading-snug">
                          Optioneel. Korte aanwijzing vóór het modelantwoord als de leerling fout zat.
                        </p>
                        <textarea
                          className="input w-full min-h-[48px] text-sm border-rose-500/25"
                          placeholder="Bv. vergeet niet te sorteren…"
                          value={q.wrongExplanation || ''}
                          onChange={e =>
                            update_question(qi, { wrongExplanation: e.target.value } as Partial<Question>)
                          }
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        <div className="fixed bottom-0 left-0 right-0 p-4 border-t border-navy-700 bg-navy-950/95 backdrop-blur-sm z-40">
          <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <span
              className={`text-xs ${save_error ? 'text-red-300' : 'text-navy-500'}`}
            >
              {save_error
                ? save_error
                : is_dirty
                  ? 'Je hebt niet-opgeslagen wijzigingen.'
                  : 'Alles is opgeslagen op de server.'}
            </span>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving || !is_dirty}
              className="btn-primary flex items-center gap-2 disabled:opacity-45"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              Wijzigingen opslaan
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
