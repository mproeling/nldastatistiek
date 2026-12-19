import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { MessageSquare } from 'lucide-react'
import ChatModal from './ChatModal'
import { useStudent } from '../context/StudentContext'
import { useLearningContent } from '../context/LearningContentContext'

export default function FloatingChat(): JSX.Element | null {
  const [isOpen, setIsOpen] = useState(false)
  const location = useLocation()
  const { progress, currentFlashcard, currentQuizChatContext, isAuthenticated, isOnboarded } = useStudent()
  const { find_module } = useLearningContent()

  if (!isAuthenticated || !isOnboarded) return null

  /** Vollscherm /tutor gebruikt eigen ChatPanel; popup verborgen maar blijft gemount zodat geschiedenis blijft */
  const dock_hidden = location.pathname === '/tutor'

  const module_match = location.pathname.match(/^\/(module|quiz)\/([^/]+)$/)
  const current_module = module_match ? find_module(module_match[2]) : null
  const path_kind = module_match?.[1]
  const path_module_id = module_match?.[2]
  const quiz_ctx_for_route =
    path_kind === 'quiz' &&
    path_module_id &&
    currentQuizChatContext &&
    currentQuizChatContext.module_id === path_module_id
      ? currentQuizChatContext
      : null
  const module_context = current_module
    ? {
        module_title: current_module.title,
        module_description: current_module.description,
        module_summary: current_module.summary,
        flashcard_topics: (current_module.flashcards || []).map(f => f.front),
        current_score: progress[current_module.id]?.score ?? 0,
        page: path_kind as 'module' | 'quiz',
        current_flashcard: currentFlashcard,
        current_quiz_question: quiz_ctx_for_route,
      }
    : null

  return (
    <>
      {!dock_hidden && (
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="fixed bottom-6 right-6 z-[60] w-14 h-14 bg-gold text-navy-950 rounded-full shadow-lg shadow-gold/20 flex items-center justify-center hover:bg-gold-light hover:scale-105 transition-all duration-200"
          title={isOpen ? 'Sluiten' : 'Aton openen'}
        >
          <MessageSquare size={24} />
        </button>
      )}

      <ChatModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        moduleContext={module_context}
        dockHidden={dock_hidden}
      />
    </>
  )
}
