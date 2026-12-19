import { useState, useRef, useEffect, useLayoutEffect, useMemo } from 'react'
import { Send, Bot, User, Sparkles, RotateCcw, X, Plus, Pencil, AlertTriangle } from 'lucide-react'
import ChatMessageContent from './ChatMessageContent'
import { useAtonChat, type AtonChatMessage, type AtonContextTab } from '../context/AtonChatContext'
import { useStudent } from '../context/StudentContext'
import type { Student, QuizChatQuestionSnapshot } from '../types'

/**
 * Chat: `POST /api/chat` (API proxy naar n8n). n8n kan daarna
 * `POST /api/auth/learning-history/append` met `Authorization: Bearer <token>` aanroepen;
 * `entry` moet een object of echte string zijn — niet `"{{ $json.entry }}"` (wordt "[object Object]").
 */
function learning_item_to_brief_string(item: unknown): string {
  if (typeof item === 'string') return item
  if (item && typeof item === 'object' && !Array.isArray(item)) {
    const o = item as Record<string, unknown>
    if (typeof o.summary === 'string') return o.summary
    return JSON.stringify(item)
  }
  return String(item)
}

/** Tekst voor n8n: expliciet welke oefentoetsvraag op het scherm staat. */
function quiz_snapshot_to_context_block(q: QuizChatQuestionSnapshot): string {
  const title = String(q.quiz_title ?? 'Oefentoets')
  const intro = `ACTUELE OPGAVE (oefentoets "${title}"): vraag ${q.question_number} van ${q.question_total}.\n`
  const stem = `Vraagstelling:\n"${String(q.question_text ?? '').trim()}"`
  if (q.question_type === 'mcq' && q.mcq_options && q.mcq_options.length > 0) {
    const opts = q.mcq_options.map((o) => `${o.num}. ${o.text}`).join('\n')
    return (
      `${intro}${stem}\n\nMeerkeuze-opties:\n${opts}\n\n` +
      `Richt je antwoord op DEZE opgave en deze keuzes. Geen algemene uitleg over het hele vak tenzij de student daar expliciet om vraagt. ` +
      `Bij hints: help met denkstappen zonder het juiste antwoord direct te geven.`
    )
  }
  return (
    `${intro}${stem}\n\n` +
    `Richt je antwoord op DEZE open vraag. Geen algemene uitleg over het hele vak tenzij de student daar expliciet om vraagt.`
  )
}

const DEFAULT_QUICK_QUESTIONS = [
  { key: 'help', label: 'Wat kan je doen?' },
  { key: 'stats', label: 'Leg statistieken uit' },
  { key: 'tip', label: 'Geef een leertip' },
]

const MAX_CHAT_HISTORY_MESSAGES = 80
/** Alleen de laatste N berichten gaan mee naar de server; langere threads in de UI kunnen achterblijven. */
const CHAT_LENGTH_WARN_MESSAGES = 60
/** Ruwe tekengrens (~orde grootte) voor zware antwoorden (formules, lange uitleg). */
const CHAT_LENGTH_WARN_CHARS = 42000
const MAX_CONTEXT_TABS = 6
const MAX_TAB_LABEL_LENGTH = 48

type Message = AtonChatMessage

export interface ModuleContext {
  module_title: string
  module_description: string
  module_summary?: string
  flashcard_topics: string[]
  current_score: number
  page: 'module' | 'quiz'
  current_flashcard?: { front: string; back: string } | null
  /** Gezet op /quiz/:id — exacte vraag waar de leerling op zit. */
  current_quiz_question?: QuizChatQuestionSnapshot | null
}

interface ChatPanelProps {
  moduleContext?: ModuleContext | null
  variant: 'modal' | 'page'
  surfaceActive?: boolean
  modalDockHidden?: boolean
  onClose?: () => void
  className?: string
}

function build_greeting(student: Student | null, moduleContext: ModuleContext | null): string {
  if (moduleContext?.current_quiz_question) {
    const q = moduleContext.current_quiz_question
    return `Hallo${student?.name ? ` ${student.name}` : ''}! Je zit op **vraag ${q.question_number} van ${q.question_total}** van de oefentoets *${String(q.quiz_title ?? '')}*. Waar loop je bij deze opgave vast?`
  }
  if (moduleContext) {
    return `Hallo${student?.name ? ` ${student.name}` : ''}! Ik zie dat je bezig bent met **${moduleContext.module_title}**. Waar kan ik je mee helpen?`
  }
  return `Hallo${student?.name ? ` ${student.name}` : ''}! Ik ben Aton, je tutor voor statistiek. Hoe kan ik je helpen?`
}

export default function ChatPanel({
  moduleContext = null,
  variant,
  surfaceActive = true,
  modalDockHidden = false,
  onClose,
  className = '',
}: ChatPanelProps): JSX.Element {
  const { student, aiSettings, refresh_profile } = useStudent()
  const {
    chat_restored,
    tabs,
    setTabs,
    active_tab_id,
    set_active_tab_id,
    next_tab_serial,
    set_next_tab_serial,
  } = useAtonChat()

  const [input, setInput] = useState('')
  /** Welke context-tab wacht op een AI-antwoord (alleen daar denk-indicator tonen). */
  const [thinking_tab_id, set_thinking_tab_id] = useState<string | null>(null)
  const [editing_tab_id, set_editing_tab_id] = useState<string | null>(null)
  const [editing_label, set_editing_label] = useState('')
  /** Laatste bericht of denk-indicator: bovenkant in beeld (niet de hele thread naar beneden). */
  const scroll_anchor_ref = useRef<HTMLDivElement | null>(null)
  const rename_input_ref = useRef<HTMLInputElement>(null)

  const hint_mode = (aiSettings?.hintMode ?? student?.hintMode ?? 'hints') as 'hints' | 'direct'

  const quick_questions = moduleContext?.current_quiz_question
    ? [
        { key: 'explain_q', label: 'Leg deze vraag uit' },
        { key: 'hint_q', label: 'Geef een hint (zonder het antwoord)' },
        { key: 'stuck', label: 'Ik snap er niets van' },
      ]
    : moduleContext
      ? [
          { key: 'explain', label: `Leg ${moduleContext.module_title} uit` },
          { key: 'example', label: 'Geef een voorbeeld' },
          { key: 'stuck', label: 'Ik snap er niets van' },
        ]
      : DEFAULT_QUICK_QUESTIONS

  const active_tab = useMemo(
    () => tabs.find(t => t.id === active_tab_id) ?? null,
    [tabs, active_tab_id]
  )

  const messages = active_tab?.messages ?? []

  const chat_length_stats = useMemo(() => {
    const total_chars = messages.reduce((sum, m) => sum + m.content.length, 0)
    return { total_chars, message_count: messages.length }
  }, [messages])

  const show_length_warning =
    chat_length_stats.message_count >= CHAT_LENGTH_WARN_MESSAGES ||
    chat_length_stats.total_chars >= CHAT_LENGTH_WARN_CHARS

  const show_thinking_for_active_tab =
    thinking_tab_id !== null && thinking_tab_id === active_tab_id

  useEffect(() => {
    if (!chat_restored) return
    if (!surfaceActive) return
    if (tabs.length > 0) return
    const id = crypto.randomUUID()
    const mid = Date.now()
    const greeting = build_greeting(student, moduleContext)
    setTabs([
      {
        id,
        label: 'Context 1',
        sessionId: `session-${mid}`,
        messages: [{ id: mid, role: 'assistant', content: greeting }],
      },
    ])
    set_active_tab_id(id)
  }, [chat_restored, surfaceActive, tabs.length, student, moduleContext, setTabs, set_active_tab_id])

  useEffect(() => {
    if (!editing_tab_id) return
    const id = requestAnimationFrame(() => {
      rename_input_ref.current?.focus()
      rename_input_ref.current?.select()
    })
    return () => cancelAnimationFrame(id)
  }, [editing_tab_id])

  function begin_tab_rename(tab: AtonContextTab) {
    if (editing_tab_id === tab.id) {
      rename_input_ref.current?.focus()
      return
    }
    if (editing_tab_id !== null) {
      commit_tab_label()
    }
    set_active_tab_id(tab.id)
    set_editing_tab_id(tab.id)
    set_editing_label(tab.label)
  }

  function commit_tab_label() {
    if (!editing_tab_id) return
    const prev = tabs.find(t => t.id === editing_tab_id)
    const raw = editing_label.trim()
    const next_label = raw.slice(0, MAX_TAB_LABEL_LENGTH) || prev?.label || 'Context'
    setTabs(ts => ts.map(t => (t.id === editing_tab_id ? { ...t, label: next_label } : t)))
    set_editing_tab_id(null)
  }

  function cancel_tab_rename() {
    set_editing_tab_id(null)
  }

  function scroll_anchor_into_view(behavior: ScrollBehavior = 'smooth') {
    const el = scroll_anchor_ref.current
    if (!el) return
    el.scrollIntoView({ behavior, block: 'start' })
  }

  useEffect(() => {
    scroll_anchor_into_view('smooth')
    const t = window.setTimeout(() => scroll_anchor_into_view('auto'), 120)
    return () => window.clearTimeout(t)
  }, [messages, thinking_tab_id, active_tab_id])

  useLayoutEffect(() => {
    if (!surfaceActive) return
    if (variant === 'modal' && modalDockHidden) return

    const run = () => scroll_anchor_into_view('auto')
    run()
    let inner_raf = 0
    const outer_raf = requestAnimationFrame(() => {
      inner_raf = requestAnimationFrame(run)
    })
    const t = window.setTimeout(run, 80)
    return () => {
      cancelAnimationFrame(outer_raf)
      cancelAnimationFrame(inner_raf)
      window.clearTimeout(t)
    }
  }, [surfaceActive, modalDockHidden, variant])

  function add_context_tab() {
    if (tabs.length >= MAX_CONTEXT_TABS) return
    const id = crypto.randomUUID()
    const mid = Date.now()
    const label = `Context ${next_tab_serial}`
    set_next_tab_serial(s => s + 1)
    const greeting = build_greeting(student, moduleContext)
    setTabs(prev => [
      ...prev,
      {
        id,
        label,
        sessionId: `session-${mid}`,
        messages: [{ id: mid, role: 'assistant', content: greeting }],
      },
    ])
    set_active_tab_id(id)
  }

  function remove_context_tab(tab_id: string) {
    if (tabs.length <= 1) return
    if (editing_tab_id === tab_id) set_editing_tab_id(null)
    setTabs(prev => {
      const next = prev.filter(t => t.id !== tab_id)
      if (active_tab_id === tab_id && next.length > 0) {
        set_active_tab_id(next[next.length - 1].id)
      }
      return next
    })
  }

  function reset_chat() {
    const mid = Date.now()
    const greeting = build_greeting(student, moduleContext)
    if (!active_tab_id) return
    setTabs(prev =>
      prev.map(t =>
        t.id === active_tab_id
          ? {
              ...t,
              sessionId: `session-${mid}`,
              messages: [{ id: mid, role: 'assistant', content: greeting }],
            }
          : t
      )
    )
    setInput('')
  }

  const sendMessage = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || !active_tab_id || thinking_tab_id !== null) return

    const tab_id_at_send = active_tab_id
    const tab = tabs.find(t => t.id === tab_id_at_send)
    if (!tab) return

    const user_msg: Message = { id: Date.now(), role: 'user', content: trimmed }
    const history_for_api = [...tab.messages, user_msg]

    setTabs(prev =>
      prev.map(t => (t.id === tab_id_at_send ? { ...t, messages: [...t.messages, user_msg] } : t))
    )
    setInput('')
    set_thinking_tab_id(tab_id_at_send)

    let response = 'Sorry, ik kon geen antwoord ophalen. Probeer het opnieuw.'
    try {
      const slice =
        history_for_api.length > MAX_CHAT_HISTORY_MESSAGES
          ? history_for_api.slice(-MAX_CHAT_HISTORY_MESSAGES)
          : history_for_api

      const payload: Record<string, unknown> = {
        action: 'sendMessage',
        sessionId: tab.sessionId,
        aton_tab_label: tab.label,
        chatInput: trimmed,
        chatHistory: slice.map(m => ({ role: m.role, content: m.content })),
      }

      if (moduleContext) {
        const mode = hint_mode === 'direct' ? 'directe uitleg' : 'hints en stappen'
        const page_label = moduleContext.page === 'quiz' ? 'oefentoets' : 'studiemateriaal'
        const flashcard_info = moduleContext.current_flashcard
          ? `Huidige flashcard — Vraag: "${moduleContext.current_flashcard.front}" | Antwoord: "${moduleContext.current_flashcard.back}".`
          : ''
        const quiz_block =
          moduleContext.current_quiz_question != null
            ? `\n\n${quiz_snapshot_to_context_block(moduleContext.current_quiz_question)}`
            : ''
        payload.currentModuleContent =
          `De student ${student?.name ? `(${student.name}) ` : ''}bekijkt momenteel de module "${moduleContext.module_title}" (${page_label}). ` +
          `Score: ${moduleContext.current_score}%. Uitlegvoorkeur: ${mode}. ` +
          `${flashcard_info}${quiz_block}`
      } else {
        payload.currentModuleContent =
          `${student?.name ? `De student heet ${student.name}. ` : ''}` +
          `Uitlegvoorkeur: ${hint_mode === 'direct' ? 'directe uitleg' : 'hints en stappen'}.`
      }

      const lh = student?.learningHistory
      if (Array.isArray(lh) && lh.length > 0) {
        payload.prior_learning_history = lh.map(learning_item_to_brief_string)
      }

      const jwt = localStorage.getItem('dsce_token')
      if (jwt) {
        payload.dsce_auth_token = jwt
      }
      if (student?.id) {
        payload.student_id = student.id
      }

      if (!jwt) {
        response = 'Log in om te chatten met Aton.'
      } else {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${jwt}`,
          },
          body: JSON.stringify(payload),
        })
        let data: Record<string, unknown> = {}
        try {
          data = (await res.json()) as Record<string, unknown>
        } catch {
          /* non-JSON body */
        }
        if (!res.ok) {
          response =
            typeof data.error === 'string'
              ? data.error
              : `Sorry, ik kon geen antwoord ophalen (${res.status}).`
        } else {
          const raw_out = data.output ?? data.text
          if (typeof raw_out === 'string') {
            response = raw_out
          } else if (raw_out !== undefined && raw_out !== null) {
            response = typeof raw_out === 'object' ? JSON.stringify(raw_out) : String(raw_out)
          } else {
            response = JSON.stringify(data)
          }
        }

        void refresh_profile()
      }
    } catch {
      response = 'Verbindingsfout: kon de AI-server niet bereiken.'
    }

    const ai_id = Date.now()
    set_thinking_tab_id(null)
    setTabs(prev =>
      prev.map(t =>
        t.id === tab_id_at_send
          ? { ...t, messages: [...t.messages, { id: ai_id, role: 'assistant', content: response }] }
          : t
      )
    )
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    sendMessage(input)
  }

  const card_class =
    variant === 'modal'
      ? `card h-full flex flex-col !p-0 ${className}`
      : `card flex flex-col !p-0 min-h-[500px] flex-1 ${className}`

  if (!chat_restored) {
    return (
      <div className={card_class}>
        <div className="flex flex-1 items-center justify-center min-h-[200px] text-navy-400 text-sm">
          Chats laden…
        </div>
      </div>
    )
  }

  return (
    <div className={card_class}>
      <div className="flex items-center justify-between p-4 border-b border-navy-700 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-full bg-gold/20 border border-gold/40 flex items-center justify-center shrink-0">
            <Bot size={16} className="text-gold" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-navy-50">Aton</div>
            <div className="text-xs text-navy-400 truncate">Online</div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={reset_chat}
            className="p-2 rounded-lg text-navy-400 hover:text-navy-200 hover:bg-navy-800 transition-colors"
            title="Huidige context wissen"
          >
            <RotateCcw size={15} />
          </button>
          {variant === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-navy-400 hover:text-navy-200 hover:bg-navy-800 transition-colors"
              title="Sluiten"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Context tabs */}
      <div className="flex items-center gap-1 px-2 pt-2 pb-0 border-b border-navy-800/80 shrink-0 overflow-x-auto">
        {tabs.map(t => {
          const active = t.id === active_tab_id
          return (
            <div
              key={t.id}
              className={`group flex items-center gap-0.5 rounded-t-lg border border-b-0 px-2 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-navy-800 border-navy-600 text-gold'
                  : 'bg-transparent border-transparent text-navy-400 hover:text-navy-200 hover:bg-navy-800/50'
              }`}
            >
              {editing_tab_id === t.id ? (
                <input
                  ref={rename_input_ref}
                  value={editing_label}
                  onChange={e => set_editing_label(e.target.value.slice(0, MAX_TAB_LABEL_LENGTH))}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      commit_tab_label()
                    }
                    if (e.key === 'Escape') {
                      e.preventDefault()
                      cancel_tab_rename()
                    }
                  }}
                  onBlur={() => commit_tab_label()}
                  maxLength={MAX_TAB_LABEL_LENGTH}
                  aria-label="Contextnaam"
                  className="bg-navy-900 border border-gold/50 rounded px-1.5 py-0.5 text-xs font-medium text-navy-50 min-w-[7.5rem] max-w-[14rem] w-full focus:outline-none focus:ring-1 focus:ring-gold/40"
                />
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => set_active_tab_id(t.id)}
                    onDoubleClick={e => {
                      e.preventDefault()
                      begin_tab_rename(t)
                    }}
                    className="max-w-[120px] truncate text-left"
                    title="Dubbelklik om de naam te wijzigen"
                  >
                    {t.label}
                  </button>
                  <button
                    type="button"
                    onClick={e => {
                      e.preventDefault()
                      begin_tab_rename(t)
                    }}
                    className="p-0.5 rounded text-navy-500 hover:text-gold hover:bg-navy-900/80 shrink-0 opacity-80"
                    title="Naam aanpassen"
                  >
                    <Pencil size={12} aria-hidden />
                  </button>
                </>
              )}
              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation()
                    remove_context_tab(t.id)
                  }}
                  className="p-0.5 rounded text-navy-500 hover:text-red-400 hover:bg-navy-900 opacity-70 group-hover:opacity-100"
                  title="Tab sluiten"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )
        })}
        <button
          type="button"
          onClick={add_context_tab}
          disabled={tabs.length >= MAX_CONTEXT_TABS}
          className="flex items-center gap-1 rounded-t-lg px-2 py-1.5 text-xs text-navy-400 hover:text-gold hover:bg-navy-800/50 disabled:opacity-30 shrink-0"
          title="Nieuwe context"
        >
          <Plus size={14} />
        </button>
      </div>

      <div className="flex flex-col flex-1 min-h-0">
        {show_length_warning && (
          <div
            className="shrink-0 mx-4 mt-3 mb-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm text-amber-100/95"
            role="status"
            aria-live="polite"
          >
            <div className="flex gap-2 items-start">
              <AlertTriangle
                className="shrink-0 mt-0.5 text-amber-400"
                size={18}
                aria-hidden
              />
              <div className="min-w-0 flex-1 space-y-2">
                <p>
                  Deze context is te lang ({chat_length_stats.message_count} berichten,{' '}
                  {chat_length_stats.total_chars.toLocaleString('nl-NL')} tekens) voor stabiele
                  antwoorden met het model. Alleen de laatste {MAX_CHAT_HISTORY_MESSAGES} berichten
                  worden meegestuurd — reset om opnieuw helder te beginnen.
                </p>
                <button
                  type="button"
                  onClick={reset_chat}
                  className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/50 bg-navy-900/60 px-2.5 py-1 text-xs font-medium text-amber-100 hover:bg-navy-900"
                >
                  <RotateCcw size={13} aria-hidden />
                  Context resetten
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
        {messages.map((msg, i) => {
          const is_anchor = !show_thinking_for_active_tab && i === messages.length - 1
          return (
          <div
            key={`${active_tab_id}-${msg.id}-${msg.role}`}
            ref={is_anchor ? scroll_anchor_ref : undefined}
            className={`flex gap-3 fade-in scroll-mt-2 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
          >
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                msg.role === 'user' ? 'bg-navy-700 border border-navy-600' : 'bg-gold/20 border border-gold/40'
              }`}
            >
              {msg.role === 'user' ? (
                <User size={14} className="text-navy-300" />
              ) : (
                <Bot size={14} className="text-gold" />
              )}
            </div>
            <div
              className={`max-w-[85%] min-w-0 px-4 py-3 rounded-2xl text-sm ${
                msg.role === 'user'
                  ? 'bg-navy-700 text-navy-100 rounded-tr-sm'
                  : 'bg-navy-800 text-navy-100 rounded-tl-sm border border-navy-700'
              }`}
            >
              <ChatMessageContent
                content={msg.content}
                className={msg.role === 'user' ? '[&_.chat-md]:text-navy-100' : ''}
              />
            </div>
          </div>
          )
        })}

        {show_thinking_for_active_tab && (
          <div ref={scroll_anchor_ref} className="flex gap-3 fade-in scroll-mt-2">
            <div className="w-8 h-8 rounded-full bg-gold/20 border border-gold/40 flex items-center justify-center">
              <Bot size={14} className="text-gold" />
            </div>
            <div className="bg-navy-800 border border-navy-700 px-4 py-3 rounded-2xl rounded-tl-sm">
              <div className="flex gap-1">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-navy-400 animate-bounce"
                  style={{ animationDelay: '0ms' }}
                />
                <span
                  className="w-1.5 h-1.5 rounded-full bg-navy-400 animate-bounce"
                  style={{ animationDelay: '150ms' }}
                />
                <span
                  className="w-1.5 h-1.5 rounded-full bg-navy-400 animate-bounce"
                  style={{ animationDelay: '300ms' }}
                />
              </div>
            </div>
          </div>
        )}
        </div>
      </div>

      <div className="px-4 py-2 border-t border-navy-700 shrink-0">
        <div className="flex flex-wrap gap-2">
          {quick_questions.map(q => (
            <button
              key={q.key}
              type="button"
              onClick={() => sendMessage(q.label)}
              disabled={thinking_tab_id !== null}
              className="text-xs px-3 py-1.5 rounded-full border border-navy-600 text-navy-400 hover:border-gold hover:text-gold transition-colors disabled:opacity-40 disabled:pointer-events-none"
            >
              <Sparkles size={10} className="inline mr-1" /> {q.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 border-t border-navy-700 shrink-0">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder="Stel een vraag..."
            className="input flex-1"
          />
          <button
            type="submit"
            disabled={!input.trim() || thinking_tab_id !== null}
            className="btn-primary px-4 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  )
}
