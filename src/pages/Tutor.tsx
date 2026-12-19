import Navbar from '../components/Navbar'
import ChatPanel from '../components/ChatPanel'
import { useStudent } from '../context/StudentContext'
import { learningStyleLabels } from '../data/mockAI'

export default function Tutor(): JSX.Element {
  const { student, aiSettings } = useStudent()

  const style = student?.learningStyle || 'visual'
  const mode = aiSettings?.hintMode || 'hints'
  const styleLabel = learningStyleLabels[style] || '📊 Visueel'
  const modeLabel = mode === 'direct' ? 'Directe uitleg' : 'Hints & stappen'

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <div className="flex-1 flex flex-col max-w-5xl w-full mx-auto px-4 pt-20">
        <div className="flex flex-col lg:flex-row gap-4 flex-1 py-4 min-h-0">
          <div className="lg:w-64 shrink-0 space-y-4">
            <div className="card">
              <div className="text-xs font-semibold text-gold uppercase tracking-wider mb-4">
                Jouw leerprofiel
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-navy-400">Leerstijl</span>
                  <span className="text-xs font-medium text-navy-200">{styleLabel}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-navy-400">Uitlegmodus</span>
                  <span className="text-xs font-medium text-navy-200">{modeLabel}</span>
                </div>
                {student?.timePerDay && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-navy-400">Studietijd</span>
                    <span className="text-xs font-medium text-navy-200">{student.timePerDay} min/dag</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <ChatPanel
            variant="page"
            moduleContext={null}
            className="w-full flex-1 min-h-0 max-h-[calc(100dvh-7rem)]"
          />
        </div>
      </div>
    </div>
  )
}
