import { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ChevronLeft, BookOpen, FileText, BarChart3, ChevronRight, ChevronLeft as ChevronLeftIcon } from 'lucide-react'
import Navbar from '../components/Navbar'
import XpClaimButton from '../components/XpClaimButton'
import { ModuleVisualRenderer } from '../components/ModuleVisualRenderer'
import { get_module_visuals } from '../utils/moduleVisual'
import { useStudent } from '../context/StudentContext'
import { useLearningContent } from '../context/LearningContentContext'
import type { LearningStyle, Module } from '../types'

const TABS = [
  { id: 'flashcards', label: 'Flashcards', icon: FileText },
  { id: 'visual', label: 'Visualisatie', icon: BarChart3 },
  { id: 'summary', label: 'Samenvatting', icon: BookOpen },
] as const

type ModuleTab = (typeof TABS)[number]['id']

function module_has_visuals (m: Module): boolean {
  return get_module_visuals(m).length > 0
}

function first_available_tab (module: Module, order: ModuleTab[]): ModuleTab {
  for (const t of order) {
    if (t === 'visual' && module_has_visuals(module)) return t
    if (t === 'summary' && module.summary) return t
    if (t === 'flashcards' && (module.flashcards?.length ?? 0) > 0) return t
  }
  if ((module.flashcards?.length ?? 0) > 0) return 'flashcards'
  if (module_has_visuals(module)) return 'visual'
  if (module.summary) return 'summary'
  return 'flashcards'
}

function default_tab_for_style (module: Module, style: LearningStyle | undefined): ModuleTab {
  const s: LearningStyle = style ?? 'visual'
  if (s === 'reading') return first_available_tab(module, ['summary', 'flashcards', 'visual'])
  if (s === 'visual') return first_available_tab(module, ['visual', 'flashcards', 'summary'])
  if (s === 'auditory') return first_available_tab(module, ['flashcards', 'summary', 'visual'])
  if (s === 'kinesthetic') return first_available_tab(module, ['flashcards', 'visual', 'summary'])
  return first_available_tab(module, ['flashcards', 'visual', 'summary'])
}

export default function Module(): JSX.Element {
  const { id } = useParams<{ id: string }>()
  const { progress, setCurrentFlashcard, student, claimModuleXp } = useStudent()
  const { find_module, catalogModules } = useLearningContent()
  const [activeTab, setActiveTab] = useState<ModuleTab>('flashcards')
  const [flipped, setFlipped] = useState(false)
  const [cardIndex, setCardIndex] = useState(0)
  const user_picked_tab = useRef(false)

  const module = id ? find_module(id) : undefined
  const module_index = id ? catalogModules.findIndex(m => m.id === id) : -1
  const prev_module = module_index > 0 ? catalogModules[module_index - 1] : null

  useEffect(() => {
    user_picked_tab.current = false
  }, [id])

  useEffect(() => {
    if (!module) return
    if (user_picked_tab.current) return
    if (!student) return
    setActiveTab(default_tab_for_style(module, student.learningStyle))
  }, [module, student, student?.id, student?.learningStyle])

  useEffect(() => {
    if (!module) return
    setCardIndex(0)
    setFlipped(false)
  }, [module?.id])

  const score = module ? (progress[module.id]?.score ?? 0) : 0
  const xp_pending = module ? (progress[module.id]?.xp_pending_claim ?? 0) : 0
  const flashcards = module?.flashcards || []
  const currentCard = flashcards[cardIndex]

  useEffect(() => {
    if (!module) return
    if (currentCard) setCurrentFlashcard({ front: currentCard.front, back: currentCard.back })
    return () => setCurrentFlashcard(null)
  }, [module, cardIndex, currentCard, setCurrentFlashcard])

  if (!module) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-navy-400">Module niet gevonden</p>
      </div>
    )
  }

  const handleFlip = () => {
    setFlipped(!flipped)
  }

  const handleNextCard = () => {
    if (cardIndex < flashcards.length - 1) {
      setCardIndex(c => c + 1)
      setFlipped(false)
    }
  }

  const handlePrevCard = () => {
    if (cardIndex > 0) {
      setCardIndex(c => c - 1)
      setFlipped(false)
    }
  }

  // Render flashcards tab
  const FlashcardsView = () => {
    if (flashcards.length === 0) {
      return (
        <div className="text-center py-12">
          <p className="text-navy-400">Geen flashcards beschikbaar voor deze module.</p>
        </div>
      )
    }

    return (
      <div className="flex flex-col items-center gap-6">
        <div className="text-sm text-navy-400">
          {cardIndex + 1} / {flashcards.length}
        </div>

        {/* Flashcard */}
        <div
          className="relative w-full max-w-lg cursor-pointer"
          style={{ minHeight: '240px' }}
          onClick={handleFlip}
        >
          {/* Front */}
          <div className={`flashcard-face card bg-navy-800 border-navy-600 flex flex-col items-center justify-center text-center p-8 ${flipped ? 'hidden-face' : ''}`}>
            <div className="text-xs text-navy-400 font-semibold uppercase tracking-wider mb-4">Vraag</div>
            <div className="text-lg font-semibold text-navy-50">{currentCard.front}</div>
            <div className="text-xs text-navy-500 mt-6">Klik om te draaien</div>
          </div>

          {/* Back */}
          <div className={`flashcard-face card bg-gold/10 border-gold/30 flex flex-col justify-center p-8 ${!flipped ? 'hidden-face' : ''}`}>
            <div className="text-xs text-gold font-semibold uppercase tracking-wider mb-3">Antwoord</div>
            <div className="text-sm text-navy-100 whitespace-pre-line leading-relaxed overflow-y-auto max-h-48">
              {currentCard.back}
            </div>
          </div>
        </div>

        {/* Navigation */}
        <div className="flex gap-3">
          <button
            onClick={handlePrevCard}
            disabled={cardIndex === 0}
            className="btn-secondary disabled:opacity-30"
          >
            <ChevronLeftIcon size={16} />
          </button>
          <button
            onClick={handleNextCard}
            disabled={cardIndex === flashcards.length - 1}
            className="btn-secondary disabled:opacity-30"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    )
  }

  // Render visualization tab
  const VisualView = () => {
    const accentColor = module.accentColor || '#d4af37'
    const visuals = get_module_visuals(module)
    if (visuals.length === 0) {
      return (
        <div className="text-center py-12">
          <p className="text-navy-400">Geen visualisatie beschikbaar voor deze module.</p>
        </div>
      )
    }

    return (
      <div className="space-y-10">
        {visuals.map((vis, block_i) => (
          <div key={block_i} className="space-y-6">
            {visuals.length > 1 && (
              <h3 className="text-sm font-semibold uppercase tracking-wide text-gold/90">
                Grafiek {block_i + 1}
              </h3>
            )}
            <div>
              <h3 className="text-lg font-semibold text-navy-50 mb-1">{vis.title}</h3>
              <p className="text-sm text-navy-400">{vis.description}</p>
            </div>

            <ModuleVisualRenderer visual={vis} accentColor={accentColor} />

            {vis.insights && vis.insights.length > 0 && (
              <div className="space-y-2">
                <div className="text-sm font-semibold text-navy-300 mb-3">Inzichten</div>
                {vis.insights.map((insight, i) => (
                  <div key={i} className="flex items-start gap-2.5 text-sm text-navy-200">
                    <span className="w-5 h-5 rounded-full bg-navy-700 flex items-center justify-center text-xs font-bold text-gold shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    {insight}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    )
  }

  // Render summary tab
  const SummaryView = () => {
    if (!module.summary) {
      return (
        <div className="text-center py-12">
          <p className="text-navy-400">Geen samenvatting beschikbaar voor deze module.</p>
        </div>
      )
    }

    // Simple markdown-like rendering
    const renderMarkdown = (text: string) => {
      const lines = text.split('\n')
      return lines.map((line, i) => {
        // Headers
        if (line.startsWith('## ')) {
          return (
            <h2 key={i} className="text-xl font-bold text-navy-50 mt-6 mb-3">
              {line.replace('## ', '')}
            </h2>
          )
        }
        if (line.startsWith('### ')) {
          return (
            <h3 key={i} className="text-lg font-semibold text-navy-200 mt-4 mb-2">
              {line.replace('### ', '')}
            </h3>
          )
        }

        // Tables
        if (line.includes('|')) {
          const cells = line.split('|').filter(c => c.trim())
          if (cells.length > 0) {
            const isHeader = line.includes('---')
            if (isHeader) return null

            return (
              <div key={i} className="grid gap-2 py-1" style={{ gridTemplateColumns: `repeat(${cells.length}, 1fr)` }}>
                {cells.map((cell, j) => (
                  <div key={j} className={`text-sm ${i > 0 && lines[i - 1].includes('---') ? 'font-semibold text-gold' : 'text-navy-300'}`}>
                    {cell.trim().replace(/\*\*/g, '')}
                  </div>
                ))}
              </div>
            )
          }
        }

        // Code blocks
        if (line.startsWith('```')) {
          return null // Skip code block markers, render content in between
        }

        // Bold text and general content
        const cleanLine = line.replace(/\*\*/g, '')
        if (cleanLine.trim()) {
          return (
            <p key={i} className="text-sm text-navy-300 leading-relaxed mb-2">
              {cleanLine}
            </p>
          )
        }

        return null
      })
    }

    return (
      <div className="prose prose-invert max-w-none">
        {renderMarkdown(module.summary)}
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 pt-24 pb-12">
        <Link to="/dashboard" className="flex items-center gap-1 text-navy-400 hover:text-navy-200 mb-6">
          <ChevronLeft size={16} /> Terug naar dashboard
        </Link>

        {/* Module header */}
        <div className="card mb-6">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-2xl font-bold text-navy-50 mb-1">{module.title}</h1>
              {module.subtitle?.trim() ? (
                <p className="text-sm text-gold/90 font-medium mb-2">{module.subtitle.trim()}</p>
              ) : null}
              <p className="text-navy-400">{module.description}</p>
            </div>
            <div className="text-right flex flex-col items-end gap-2">
              <div>
                <div className="text-xs text-navy-400">Voortgang</div>
                <div className="text-lg font-bold" style={{ color: module.accentColor || '#d4af37' }}>
                  {score}%
                </div>
              </div>
              {module ? (
                <XpClaimButton
                  pendingXp={xp_pending}
                  onClaim={() => claimModuleXp(module.id)}
                />
              ) : null}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-navy-800 p-1 rounded-xl border border-navy-700 mb-6">
          {TABS.map(({ id: tabId, label, icon: Icon }) => (
            <button
              key={tabId}
              onClick={() => {
                user_picked_tab.current = true
                setActiveTab(tabId)
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors flex-1 justify-center ${
                activeTab === tabId
                  ? 'bg-gold/20 text-gold border border-gold/30'
                  : 'text-navy-400 hover:text-navy-200 hover:bg-navy-700'
              }`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div className="card">
          <div className="fade-in">
            {activeTab === 'flashcards' && <FlashcardsView />}
            {activeTab === 'visual' && <VisualView />}
            {activeTab === 'summary' && <SummaryView />}
          </div>
        </div>

        {/* Navigation */}
        <div className="flex justify-between mt-6">
          {prev_module ? (
            <Link to={`/module/${prev_module.id}`} className="btn-ghost">
              <ChevronLeft size={16} /> {prev_module.title}
            </Link>
          ) : (
            <div />
          )}
          <Link to={`/quiz/${module.id}`} className="btn-primary">
            Oefentoets <ChevronRight size={16} />
          </Link>
        </div>
      </div>
    </div>
  )
}
