import { useState, useEffect, useRef, useMemo } from 'react'
import { Eye, BookOpen, Headphones, Hand, Save, Upload, Trash2, FileText, File, X, Loader2, MessageSquare, ChevronRight, Braces, Wrench, Info } from 'lucide-react'
import Navbar from '../components/Navbar'
import { useStudent } from '../context/StudentContext'
import type { LearningStyle } from '../types'

const LEARNING_STYLES: { id: LearningStyle; icon: typeof Eye; label: string; desc: string }[] = [
  { id: 'visual', icon: Eye, label: 'Visueel', desc: 'Grafieken, schema\'s, mindmaps' },
  { id: 'reading', icon: BookOpen, label: 'Lezen/schrijven', desc: 'Tekst, notities, definities' },
  { id: 'auditory', icon: Headphones, label: 'Auditief', desc: 'Gesprek, uitleg, herhaling' },
  { id: 'kinesthetic', icon: Hand, label: 'Kinesthetisch', desc: 'Oefeningen, hands-on' },
]

const ALLOWED_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]

const ALLOWED_EXTENSIONS = '.pdf, .docx, .txt'

/** Standaard bij openen van de test; zelfde vorm als `battle.js` naar n8n stuurt. */
const N8N_TEST_DEFAULT_INPUT = `{
  "task": "generate_battle_round",
  "output_schema": "battle_questions_v1",
  "context": {
    "language": "nl",
    "topic": "Kansrekening",
    "n_questions": 3,
    "difficulty": "intermediate"
  }
}`

/** Zie modular workflow: quiz_questions_v1, battle_questions_v1, generic_json_v1. `task` is vrije instructie voor het model. */
const N8N_CUSTOM_PROMPT_JSON_EXAMPLES: { label: string; hint: string; json: string }[] = [
  {
    label: 'Battle-vragen',
    hint: 'output_schema battle_questions_v1 — korte toetsvragen (zoals bij battles)',
    json: N8N_TEST_DEFAULT_INPUT.trim(),
  },
  {
    label: 'Oefentoets / module-quiz',
    hint: 'output_schema quiz_questions_v1 — zelfde JSON-vorm met mcq/open vragen',
    json: `{
  "task": "generate_practice_quiz",
  "output_schema": "quiz_questions_v1",
  "context": {
    "language": "nl",
    "topic": "Hypothesetoetsen en p-waarde",
    "n_questions": 4,
    "difficulty": "beginner",
    "question_types": ["mcq", "open"]
  }
}`,
  },
  {
    label: 'Generiek JSON',
    hint: 'output_schema generic_json_v1 — eigen velden via context.response_shape',
    json: `{
  "task": "extract_structured_notes",
  "output_schema": "generic_json_v1",
  "context": {
    "language": "nl",
    "response_shape": {
      "summary": "korte samenvatting in het Nederlands",
      "keywords": "array van exact 5 steekwoorden (strings)"
    },
    "source_paragraph": "Het centrale limietstelling zegt dat de som (of het gemiddelde) van veel onafhankelijke stochastische variabelen ongeveer normaal verdeeld is, ook als de oorspronkelijke verdeling dat niet is."
  }
}`,
  },
  {
    label: 'Minimaal generiek',
    hint: 'generic_json_v1 zonder response_shape → model levert { result: string }',
    json: `{
  "task": "one_line_definition",
  "output_schema": "generic_json_v1",
  "context": {
    "language": "nl",
    "term": "standaarddeviatie"
  }
}`,
  },
]

const LS_DEVELOPER_SETTINGS = 'dsce_developer_settings'

interface RagDocument {
  id: number
  filename: string
  mimetype: string
  size: number
  uploaded_at: string
}

interface RagDocumentViewer extends RagDocument {
  viewer_url: string
}

type AtonChatRow = {
  session_id: string
  tab_label: string | null
  role: 'user' | 'assistant'
  content: string
  created_at: string
}

function group_aton_sessions(rows: AtonChatRow[]): Array<{
  session_id: string
  tab_label: string | null
  messages: AtonChatRow[]
}> {
  const sessions: Array<{ session_id: string; tab_label: string | null; messages: AtonChatRow[] }> = []
  const idx = new Map<string, number>()
  for (const r of rows) {
    const existing = idx.get(r.session_id)
    if (existing === undefined) {
      idx.set(r.session_id, sessions.length)
      sessions.push({
        session_id: r.session_id,
        tab_label: r.tab_label,
        messages: [r],
      })
    } else {
      const s = sessions[existing]
      if (!s.tab_label && r.tab_label) s.tab_label = r.tab_label
      s.messages.push(r)
    }
  }
  return sessions
}

function format_bytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function FileIcon({ mimetype }: { mimetype: string }) {
  if (mimetype === 'application/pdf') return <FileText size={16} className="text-red-400" />
  if (mimetype.includes('wordprocessingml')) return <FileText size={16} className="text-blue-400" />
  return <File size={16} className="text-navy-400" />
}

export default function Settings(): JSX.Element {
  const { student, setAiSettings, aiSettings, refresh_profile, isAdmin } = useStudent()
  const [style, setStyle] = useState<LearningStyle>(student?.learningStyle || 'visual')
  const [hintMode, setHintMode] = useState<'hints' | 'direct'>(aiSettings?.hintMode || 'hints')
  const [saving, set_saving] = useState(false)
  const [save_error, set_save_error] = useState<string | null>(null)

  const [rag_docs, set_rag_docs] = useState<RagDocument[]>([])
  const [uploading, set_uploading] = useState(false)
  const [messages, set_messages] = useState<{ type: 'error' | 'warning'; text: string }[]>([])
  const [drag_over, set_drag_over] = useState(false)
  const file_input_ref = useRef<HTMLInputElement>(null)
  const [viewed_doc, set_viewed_doc] = useState<RagDocumentViewer | null>(null)
  const blob_url_ref = useRef<string | null>(null)
  const [n8n_test_input, set_n8n_test_input] = useState(N8N_TEST_DEFAULT_INPUT)
  const [n8n_test_result, set_n8n_test_result] = useState('')
  const [n8n_test_loading, set_n8n_test_loading] = useState(false)
  const [n8n_test_error, set_n8n_test_error] = useState<string | null>(null)
  const [n8n_help_open, set_n8n_help_open] = useState(false)
  const [developer_settings_on, set_developer_settings_on] = useState(false)
  /** Eén keer per ingelogde gebruiker: vorm vullen vanuit profiel (voorkomt race met async refresh). */
  const profile_synced_for = useRef<string | null>(null)

  useEffect(() => {
    void fetch_docs()
  }, [])

  useEffect(() => {
    try {
      set_developer_settings_on(localStorage.getItem(LS_DEVELOPER_SETTINGS) === 'true')
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    void refresh_profile()
  }, [refresh_profile])

  useEffect(() => {
    if (!student) {
      profile_synced_for.current = null
      return
    }
    if (profile_synced_for.current === student.id) return
    profile_synced_for.current = student.id
    setStyle(student.learningStyle || 'visual')
    const mode = (student.explanationMode || student.hintMode || 'hints') as 'hints' | 'direct'
    setHintMode(mode)
    setAiSettings((prev) => ({ ...prev, hintMode: mode }))
  }, [student, setAiSettings])

  function auth_headers(): HeadersInit {
    const token = localStorage.getItem('dsce_token')
    return token ? { Authorization: `Bearer ${token}` } : {}
  }

  function persist_developer_settings(on: boolean): void {
    set_developer_settings_on(on)
    try {
      localStorage.setItem(LS_DEVELOPER_SETTINGS, on ? 'true' : 'false')
    } catch {
      /* ignore */
    }
  }

  async function run_n8n_custom_prompt_test(): Promise<void> {
    set_n8n_test_error(null)
    let parsed: unknown
    try {
      parsed = JSON.parse(n8n_test_input) as unknown
    } catch {
      set_n8n_test_error('Invoer is geen geldige JSON.')
      return
    }
    if (parsed == null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      set_n8n_test_error('Body moet een JSON-object zijn (geen array).')
      return
    }
    set_n8n_test_loading(true)
    try {
      const res = await fetch('/api/admin/n8n-custom-prompt-test', {
        method: 'POST',
        headers: { ...auth_headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      })
      const text = await res.text()
      let out: unknown
      try {
        out = JSON.parse(text) as unknown
      } catch {
        out = text
      }
      set_n8n_test_result(typeof out === 'string' ? out : JSON.stringify(out, null, 2))
      if (!res.ok) {
        const err_msg =
          typeof out === 'object' && out != null && 'error' in out
            ? String((out as { error?: string }).error)
            : `HTTP ${res.status}`
        set_n8n_test_error(err_msg)
      }
    } catch (e) {
      set_n8n_test_result('')
      set_n8n_test_error(e instanceof Error ? e.message : 'Netwerkfout')
    } finally {
      set_n8n_test_loading(false)
    }
  }

  async function fetch_docs() {
    try {
      const res = await fetch('/api/rag/files', { headers: auth_headers() })
      if (res.ok) set_rag_docs(await res.json())
    } catch {
      // silently ignore — API may not be running in dev without docker
    }
  }

  function add_message(type: 'error' | 'warning', text: string) {
    set_messages((prev) => [...prev, { type, text }])
  }

  async function upload_file(file: File) {
    if (!ALLOWED_TYPES.includes(file.type)) {
      add_message('error', `"${file.name}": bestandstype niet toegestaan. Gebruik: ${ALLOWED_EXTENSIONS}`)
      return
    }

    if (file.size > 100 * 1024 * 1024) {
      add_message('error', `"${file.name}" is te groot (${format_bytes(file.size)}). Maximum is 100 MB.`)
      return
    }

    set_uploading(true)

    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/rag/upload', { method: 'POST', headers: auth_headers(), body: form })
      if (res.status === 409) {
        const { error } = await res.json()
        add_message('warning', error)
      } else if (!res.ok) {
        const { error } = await res.json()
        add_message('error', `"${file.name}": ${error || 'upload mislukt'}`)
      } else {
        await fetch_docs()
      }
    } catch {
      add_message('error', `"${file.name}": kon geen verbinding maken met de API`)
    } finally {
      set_uploading(false)
    }
  }

  async function open_doc(doc: RagDocument) {
    // Revoke any previous blob URL to avoid memory leaks
    if (blob_url_ref.current) {
      URL.revokeObjectURL(blob_url_ref.current)
      blob_url_ref.current = null
    }

    const is_docx = doc.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

    if (is_docx) {
      try {
        const res = await fetch(`/api/rag/files/${doc.id}/html`, { headers: auth_headers() })
        if (!res.ok) throw new Error('html')
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        blob_url_ref.current = url
        set_viewed_doc({ ...doc, viewer_url: url })
      } catch {
        add_message('error', `"${doc.filename}": kon document niet ophalen`)
      }
      return
    }

    try {
      // Fetch as blob and create a local object URL so the browser renders it natively
      const res = await fetch(`/api/rag/files/${doc.id}/raw`, { headers: auth_headers() })
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      blob_url_ref.current = url
      set_viewed_doc({ ...doc, viewer_url: url })
    } catch {
      add_message('error', `"${doc.filename}": kon document niet ophalen`)
    }
  }

  function close_viewer() {
    if (blob_url_ref.current) {
      URL.revokeObjectURL(blob_url_ref.current)
      blob_url_ref.current = null
    }
    set_viewed_doc(null)
  }

  async function delete_doc(doc: RagDocument) {
    try {
      const res = await fetch(`/api/rag/files/${doc.id}`, { method: 'DELETE', headers: auth_headers() })
      if (!res.ok) throw new Error('delete')
      set_rag_docs((prev) => prev.filter((d) => d.id !== doc.id))
    } catch {
      add_message('error', `"${doc.filename}": verwijderen mislukt`)
    }
  }

  function on_file_change(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || [])
    files.forEach(upload_file)
    e.target.value = ''
  }

  function on_drop(e: React.DragEvent) {
    e.preventDefault()
    set_drag_over(false)
    Array.from(e.dataTransfer.files).forEach(upload_file)
  }

  const is_dirty = useMemo(() => {
    if (!student) return false
    const base_style = student.learningStyle || 'visual'
    const base_hint = (student.explanationMode || student.hintMode || 'hints') as 'hints' | 'direct'
    return style !== base_style || hintMode !== base_hint
  }, [student, style, hintMode])

  const handleSave = async () => {
    set_save_error(null)
    const token = localStorage.getItem('dsce_token')
    if (!token) {
      set_save_error('Niet ingelogd.')
      return
    }
    set_saving(true)
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          learning_style: style,
          explanation_mode: hintMode,
        }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        set_save_error(data.error || 'Opslaan mislukt')
        return
      }
      setAiSettings({ ...aiSettings, hintMode })
      await refresh_profile()
    } catch {
      set_save_error('Geen verbinding met de server.')
    } finally {
      set_saving(false)
    }
  }

  const [chat_rows, set_chat_rows] = useState<AtonChatRow[]>([])
  const [chat_loading, set_chat_loading] = useState(false)
  const [chat_error, set_chat_error] = useState<string | null>(null)
  const [open_chat_session, set_open_chat_session] = useState<string | null>(null)

  useEffect(() => {
    const token = localStorage.getItem('dsce_token')
    if (!token) return
    set_chat_loading(true)
    fetch('/api/auth/chat-history', { headers: auth_headers() })
      .then(async (res) => {
        if (!res.ok) throw new Error('Laden mislukt')
        return res.json()
      })
      .then((rows: AtonChatRow[]) => set_chat_rows(rows))
      .catch((e) => set_chat_error(e instanceof Error ? e.message : 'Fout'))
      .finally(() => set_chat_loading(false))
  }, [student?.id])

  const chat_sessions = useMemo(() => group_aton_sessions(chat_rows), [chat_rows])

  return (
    <div className="min-h-screen pb-28">
      {viewed_doc && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4" onClick={close_viewer}>
          <div className="bg-navy-900 border border-navy-700 rounded-2xl w-full max-w-4xl h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-navy-700 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <FileIcon mimetype={viewed_doc.mimetype} />
                <span className="font-semibold text-navy-100 truncate">{viewed_doc.filename}</span>
                <span className="text-xs text-navy-500 shrink-0">{format_bytes(viewed_doc.size)}</span>
              </div>
              <button onClick={close_viewer} className="ml-4 p-1.5 rounded-lg text-navy-400 hover:text-navy-100 hover:bg-navy-700 transition-all shrink-0">
                <X size={16} />
              </button>
            </div>
            <iframe
              src={viewed_doc.viewer_url}
              className="flex-1 w-full rounded-b-2xl bg-white"
              title={viewed_doc.filename}
            />
          </div>
        </div>
      )}
      <Navbar />
      <div className="max-w-6xl mx-auto px-4 pt-24 space-y-6">
        <h1 className="text-2xl font-bold text-navy-50">Instellingen</h1>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="card">
            <div className="text-xs font-semibold text-gold uppercase tracking-wider mb-4">Leerstijl</div>
            <div className="grid grid-cols-2 gap-3">
              {LEARNING_STYLES.map(({ id, icon: Icon, label, desc }) => (
                <button
                  key={id}
                  onClick={() => setStyle(id)}
                  className={`p-4 rounded-xl border text-left transition-all ${
                    style === id
                      ? 'border-gold bg-gold/10 text-navy-50'
                      : 'border-navy-700 bg-navy-800/50 text-navy-300 hover:border-navy-500'
                  }`}
                >
                  <Icon size={20} className={style === id ? 'text-gold mb-2' : 'text-navy-400 mb-2'} />
                  <div className="font-semibold text-sm">{label}</div>
                  <div className="text-xs mt-0.5 opacity-70">{desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="text-xs font-semibold text-gold uppercase tracking-wider mb-4">Uitlegmodus (Aton)</div>
            <div className="space-y-3">
              {[
                { id: 'hints', label: 'Hints & stappen', desc: 'Aton geeft hints, jij werkt toe naar het antwoord' },
                { id: 'direct', label: 'Directe uitleg', desc: 'Aton legt direct en volledig uit' },
              ].map(({ id, label, desc }) => (
                <button
                  key={id}
                  onClick={() => setHintMode(id as typeof hintMode)}
                  className={`w-full p-4 rounded-xl border text-left transition-all ${
                    hintMode === id
                      ? 'border-gold bg-gold/10'
                      : 'border-navy-700 bg-navy-800/50 hover:border-navy-500'
                  }`}
                >
                  <div className={`font-semibold mb-0.5 ${hintMode === id ? 'text-gold' : 'text-navy-200'}`}>{label}</div>
                  <div className="text-xs text-navy-400">{desc}</div>
                </button>
              ))}
            </div>
          </div>


          <div className="card">
            <div className="flex items-start gap-2 mb-2">
              <MessageSquare size={18} className="text-gold shrink-0 mt-0.5" aria-hidden />
              <div>
                <div className="text-xs font-semibold text-gold uppercase tracking-wider">Aton-chatgeschiedenis</div>
                <p className="text-xs text-navy-400 mt-1">
                  Je gesprekken met Aton die op de server zijn opgeslagen. Alleen nieuwe berichten vanaf deze update verschijnen hier.
                </p>
              </div>
            </div>
            {chat_loading && (
              <p className="text-sm text-navy-500 py-2 flex items-center gap-2">
                <Loader2 size={14} className="animate-spin" /> Laden...
              </p>
            )}
            {chat_error && <p className="text-xs text-red-400 mt-2">{chat_error}</p>}
            {!chat_loading && chat_sessions.length === 0 && (
              <p className="text-sm text-navy-500 py-2">Nog geen chatgeschiedenis opgeslagen op de server.</p>
            )}
            {!chat_loading && chat_sessions.length > 0 && (
              <div className="mt-2 max-h-[min(22rem,50vh)] overflow-y-auto overflow-x-hidden rounded-lg pr-1 overscroll-contain">
                <ul className="space-y-2">
                  {chat_sessions.map((sess) => {
                    const expanded = open_chat_session === sess.session_id
                    const last_at = sess.messages.length > 0 ? sess.messages[sess.messages.length - 1].created_at : ''
                    return (
                      <li key={sess.session_id} className="border border-navy-700 rounded-lg overflow-hidden">
                        <button
                          type="button"
                          onClick={() => set_open_chat_session(expanded ? null : sess.session_id)}
                          className="w-full flex items-center justify-between gap-3 p-3 text-left hover:bg-navy-800/50"
                        >
                          <div>
                            <div className="text-sm font-medium text-navy-100">
                              {sess.tab_label || 'Chat'} · {sess.messages.length} berichten
                            </div>
                            <div className="text-xs text-navy-500 font-mono truncate max-w-[280px]">
                              {sess.session_id}
                            </div>
                            {last_at && (
                              <div className="text-xs text-navy-500">
                                Laatste: {new Date(last_at).toLocaleString('nl-NL')}
                              </div>
                            )}
                          </div>
                          <ChevronRight
                            size={16}
                            className={`shrink-0 text-navy-400 transition-transform ${expanded ? 'rotate-90' : ''}`}
                          />
                        </button>
                        {expanded && (
                          <div className="border-t border-navy-800 p-3 space-y-3 bg-navy-950/40 max-h-[320px] overflow-y-auto">
                            {sess.messages.map((m, j) => (
                              <div
                                key={`${sess.session_id}-${j}-${m.created_at}`}
                                className={`text-sm rounded-lg p-3 border whitespace-pre-wrap ${
                                  m.role === 'user'
                                    ? 'border-navy-600 bg-navy-900/40 text-navy-100 ml-4'
                                    : 'border-gold/25 bg-gold/5 text-navy-100 mr-4'
                                }`}
                              >
                                <div className="text-[10px] uppercase tracking-wide text-navy-500 mb-1">
                                  {m.role === 'user' ? 'Jij' : 'Aton'} · {new Date(m.created_at).toLocaleString('nl-NL')}
                                </div>
                                {m.content}
                              </div>
                            ))}
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </div>

          <div className="card">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 mb-1">
              <span className="text-xs font-semibold text-gold uppercase tracking-wider">Studiebronnen ({rag_docs.length})</span>
            </div>
            <p className="text-xs text-navy-400 mb-4">
              {isAdmin
                ? 'Kennisbron voor Aton. Upload studiebronnen (PDF, DOCX, TXT).'
                : 'Kennisbron voor Aton. Alleen beheerders kunnen bestanden toevoegen of verwijderen; je kunt de lijst wel bekijken.'}
            </p>

            {/* Drop zone — alleen admin */}
            {isAdmin && (
            <div
              onDragOver={(e) => { e.preventDefault(); set_drag_over(true) }}
              onDragLeave={() => set_drag_over(false)}
              onDrop={on_drop}
              onClick={() => file_input_ref.current?.click()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                drag_over
                  ? 'border-gold bg-gold/10'
                  : 'border-navy-600 hover:border-navy-400 bg-navy-800/30'
              }`}
            >
              <Upload size={24} className="mx-auto mb-2 text-navy-400" />
              {uploading ? (
                <p className="text-sm text-navy-300">Uploaden...</p>
              ) : (
                <>
                  <p className="text-sm text-navy-300">Sleep een bestand hierheen of klik om te kiezen</p>
                  <p className="text-xs text-navy-500 mt-1">{ALLOWED_EXTENSIONS} - max 100 MB</p>
                </>
              )}
              <input
                ref={file_input_ref}
                type="file"
                accept={ALLOWED_EXTENSIONS}
                multiple
                className="hidden"
                onChange={on_file_change}
              />
            </div>
            )}

            {messages.length > 0 && (
              <ul className="mt-3 space-y-1">
                {messages.map((m, i) => (
                  <li key={i} className={`text-xs flex items-start justify-between gap-2 ${m.type === 'warning' ? 'text-yellow-400' : 'text-red-400'}`}>
                    <span>{m.text}</span>
                    <button onClick={() => set_messages((prev) => prev.filter((_, j) => j !== i))} className="shrink-0 opacity-60 hover:opacity-100">
                      <X size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {/* File list */}
            {rag_docs.length > 0 && (
              <div className="mt-4 max-h-[min(22rem,50vh)] overflow-y-auto overflow-x-hidden rounded-lg pr-1 overscroll-contain">
                <ul className="space-y-2">
                  {rag_docs.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between p-3 rounded-lg bg-navy-800/50 border border-navy-700">
                      <button onClick={() => open_doc(doc)} className="flex items-center gap-2 min-w-0 hover:opacity-80 transition-opacity">
                        <FileIcon mimetype={doc.mimetype} />
                        <span className="text-sm text-navy-200 truncate">{doc.filename}</span>
                        <span className="text-xs text-navy-500 shrink-0">{format_bytes(doc.size)}</span>
                      </button>
                      {isAdmin && (
                      <button
                        onClick={() => delete_doc(doc)}
                        className="ml-3 p-1.5 rounded-lg text-navy-500 hover:text-red-400 hover:bg-red-400/10 transition-all shrink-0"
                        title="Verwijderen"
                      >
                        <Trash2 size={14} />
                      </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {rag_docs.length === 0 && !uploading && (
              <p className="text-xs text-navy-500 mt-3 text-center">Nog geen studiebronnen geüpload.</p>
            )}
          </div>
        </div>

          <div className="card border border-navy-600/60 bg-navy-950/20">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-1">
              <div className="flex items-start gap-2">
                <Wrench size={18} className="text-navy-400 shrink-0 mt-0.5" aria-hidden />
                <div>
                  <div className="text-xs font-semibold text-navy-400 uppercase tracking-wider">Ontwikkelaar</div>
                  <p className="text-xs text-navy-500 mt-1 max-w-xl">
                    Zet aan om ontwikkelaarstools te tonen. Alleen wat nodig is verschijnt hieronder; de schakelaar staat
                    uitsluitend in <code className="text-navy-400">localStorage</code> op dit apparaat (andere browsers of
                    profielen zien het niet).
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 sm:shrink-0">
                <span id="developer-settings-label" className="text-xs text-navy-400">
                  Ontwikkelaarsinstellingen
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={developer_settings_on}
                  aria-labelledby="developer-settings-label"
                  onClick={() => persist_developer_settings(!developer_settings_on)}
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/50 ${
                    developer_settings_on ? 'bg-gold/80' : 'bg-navy-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-navy-950 shadow transition-transform duration-200 ease-out ${
                      developer_settings_on ? 'translate-x-[1.375rem]' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {developer_settings_on && !isAdmin && (
              <p className="text-xs text-navy-500 mt-4 border-t border-navy-800 pt-4">
                De n8n-webhooktest is alleen beschikbaar voor beheerders. Schakel elders naar een admin-account of vraag
                toegang.
              </p>
            )}

            {developer_settings_on && isAdmin && (
              <div className="mt-4 pt-4 border-t border-navy-800 space-y-3">
                <div className="flex items-start gap-2">
                  <Braces size={18} className="text-gold shrink-0 mt-0.5" aria-hidden />
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="text-xs font-semibold text-gold uppercase tracking-wider">
                        n8n modular prompt (test)
                      </div>
                      <button
                        type="button"
                        id="n8n-help-trigger"
                        aria-expanded={n8n_help_open}
                        aria-controls="n8n-modular-help-panel"
                        title={n8n_help_open ? 'Uitleg verbergen' : 'Uitleg tonen'}
                        onClick={() => set_n8n_help_open((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-navy-600 bg-navy-900/70 px-2.5 py-1 text-xs text-navy-300 hover:border-gold/45 hover:text-gold-200/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
                      >
                        <Info size={14} className="text-gold/90 shrink-0" aria-hidden />
                        Uitleg
                      </button>
                    </div>
                    <p className="text-xs text-navy-500">
                      Gebruik de voorbeelden of eigen JSON en klik op <strong className="text-navy-400 font-medium">Webhook uitvoeren</strong>.{' '}
                      <button
                        type="button"
                        className="text-gold/90 hover:text-gold underline-offset-2 hover:underline font-medium"
                        aria-expanded={n8n_help_open}
                        aria-controls="n8n-modular-help-panel"
                        onClick={() => set_n8n_help_open((v) => !v)}
                      >
                        {n8n_help_open ? 'Uitleg inklappen' : 'Meer uitleg openen'}
                      </button>
                    </p>
                    <div
                      id="n8n-modular-help-panel"
                      role="region"
                      aria-labelledby="n8n-help-trigger"
                      hidden={!n8n_help_open}
                      className="space-y-3"
                    >
                      <div className="rounded-lg border border-navy-700/90 bg-navy-900/50 px-3 py-2.5 space-y-3">
                        <p className="text-xs text-navy-400">
                          Stuur met <code className="text-navy-300">task</code>, <code className="text-navy-300">output_schema</code> en{' '}
                          <code className="text-navy-300">context</code> wat de AI moet maken — <strong className="text-navy-300 font-medium">hier test je dat</strong>;{' '}
                          werkt het, dan zet je dezelfde JSON in een <strong className="text-navy-300 font-medium">API-route</strong> voor productie.
                        </p>
                        <div className="rounded-md border border-gold/25 bg-gold/[0.06] px-3 py-2 space-y-1.5">
                          <div className="text-[0.65rem] font-semibold uppercase tracking-wider text-gold/90">
                            Voorbeelden
                          </div>
                          <p className="text-xs text-navy-300">
                            <strong className="text-navy-200 font-medium">Battle-vragen</strong> —{' '}
                            <code className="text-navy-400">battle_questions_v1</code> + <code className="text-navy-400">context</code> met o.a. topic/aantal/moeilijkheid; knop{' '}
                            <strong className="text-navy-200 font-medium">Battle-vragen</strong> vult een start voor je in.
                          </p>
                          <p className="text-xs text-navy-300">
                            <strong className="text-navy-200 font-medium">Één prompt, eigen output</strong> —{' '}
                            <code className="text-navy-400">generic_json_v1</code>, in <code className="text-navy-400">task</code> beschrijf je het doel; in{' '}
                            <code className="text-navy-400">context</code> je tekst en eventueel <code className="text-navy-400">response_shape</code> — zelfde webhook, geen extra n8n-flow.
                          </p>
                        </div>
                        <p className="text-xs text-navy-500">
                          De app stuurt je JSON via de API naar <code className="text-navy-400">N8N_CUSTOM_PROMPT_WEBHOOK</code> (niet rechtstreeks uit de browser). Verplicht:{' '}
                          <code className="text-navy-400">task</code>, één van{' '}
                          <code className="text-navy-400">quiz_questions_v1</code> / <code className="text-navy-400">battle_questions_v1</code> /{' '}
                          <code className="text-navy-400">generic_json_v1</code>, en <code className="text-navy-400">context</code> (object; velden zijn vooral conventie).
                        </p>
                      </div>
                      <div className="rounded-lg border border-navy-700/80 bg-navy-900/40 px-3 py-2">
                        <div className="text-[0.65rem] font-semibold uppercase tracking-wider text-navy-400 mb-1.5">
                          Stappen
                        </div>
                        <ol className="text-xs text-navy-300 space-y-1 list-decimal list-inside marker:text-navy-500">
                          <li>
                            <code className="text-navy-400">N8N_CUSTOM_PROMPT_WEBHOOK</code> op de API zetten en API herstarten/herbouwen indien gewijzigd.
                          </li>
                          <li>
                            Front-end met werkende <code className="text-navy-400">/api</code> (bv. <code className="text-navy-400">npm run dev</code> + API :3001, of Docker + proxy).
                          </li>
                          <li>
                            JSON hieronder plakken (object, geen array), <strong className="text-navy-200 font-medium">Webhook uitvoeren</strong>; antwoord onder Resultaat, fouten in het rood.
                          </li>
                        </ol>
                      </div>
                      <p className="text-xs text-navy-400">
                        <span className="font-medium text-navy-300">n8n-URL:</span> productie{' '}
                        <code className="text-navy-300">…/webhook/custom-prompt</code> (Docker: bv.{' '}
                        <code className="text-navy-300">http://n8n:5678/…</code>). Editor-test:{' '}
                        <code className="text-navy-300">…/webhook-test/custom-prompt</code> (alleen als de API die host echt bereikt).
                      </p>
                      <div className="rounded-lg border border-amber-700/40 bg-amber-950/20 px-3 py-2 text-xs text-amber-200/95">
                        <div className="font-semibold text-amber-100/90 mb-1">
                          <code className="text-amber-100/95">Cannot POST /api/admin/n8n-custom-prompt-test</code>
                        </div>
                        <p className="text-amber-200/85">
                          Geen API-route of proxy: nieuwste API draaien, <code className="text-amber-100/90">/api</code> laten proxyen — niet alleen statische <code className="text-amber-100/90">dist/</code> zonder backend.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                {n8n_test_error && <p className="text-xs text-red-400">{n8n_test_error}</p>}
                <div>
                  <label className="block text-xs font-medium text-navy-400 mb-1">Invoer (JSON)</label>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {N8N_CUSTOM_PROMPT_JSON_EXAMPLES.map((ex) => (
                      <button
                        key={ex.label}
                        type="button"
                        title={ex.hint}
                        onClick={() => {
                          set_n8n_test_error(null)
                          set_n8n_test_input(ex.json)
                        }}
                        className="text-xs px-2.5 py-1 rounded-md border border-navy-600 bg-navy-900/60 text-navy-200 hover:border-gold/50 hover:text-gold-200/95 transition-colors"
                      >
                        {ex.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={n8n_test_input}
                    onChange={(e) => set_n8n_test_input(e.target.value)}
                    spellCheck={false}
                    className="w-full min-h-[11rem] rounded-lg border border-navy-600 bg-navy-900/80 px-3 py-2 text-sm text-navy-100 font-mono placeholder:text-navy-600 focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold/40 resize-y"
                    autoComplete="off"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void run_n8n_custom_prompt_test()}
                    disabled={n8n_test_loading}
                    className="btn-primary inline-flex items-center gap-2 disabled:opacity-45 text-sm py-2 px-4"
                  >
                    {n8n_test_loading ? <Loader2 size={16} className="animate-spin" /> : null}
                    Webhook uitvoeren
                  </button>
                </div>
                <div>
                  <label className="block text-xs font-medium text-navy-400 mb-1">Resultaat</label>
                  <textarea
                    value={n8n_test_result}
                    readOnly
                    placeholder="Antwoord van n8n verschijnt hier…"
                    className="w-full min-h-[14rem] rounded-lg border border-navy-600 bg-navy-950/60 px-3 py-2 text-sm text-navy-200 font-mono focus:outline-none resize-y"
                  />
                </div>
              </div>
            )}
          </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 p-4 border-t border-navy-700 bg-navy-950/95 backdrop-blur-sm z-40">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <span className={`text-xs ${save_error ? 'text-red-300' : 'text-navy-500'}`}>
            {save_error
              ? save_error
              : is_dirty
                ? 'Je hebt niet-opgeslagen wijzigingen.'
                : 'Alles is opgeslagen op de server.'}
          </span>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !is_dirty}
            className="btn-primary flex items-center gap-2 disabled:opacity-45"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Wijzigingen opslaan
          </button>
        </div>
      </div>
    </div>
  )
}
