import ChatPanel, { type ModuleContext } from './ChatPanel'

export type { ModuleContext }

interface ChatModalProps {
  isOpen: boolean
  onClose: () => void
  moduleContext?: ModuleContext | null
  /** Hide dock + backdrop but keep ChatPanel mounted (e.g. full-page /tutor) so history persists */
  dockHidden?: boolean
}

export default function ChatModal({ isOpen, onClose, moduleContext, dockHidden = false }: ChatModalProps): JSX.Element {
  const hidden = !isOpen || dockHidden
  return (
    <>
      {isOpen && !dockHidden && (
        <div
          className="fixed inset-0 bg-navy-950/50 z-40"
          onClick={onClose}
          aria-hidden={hidden}
        />
      )}
      <div
        className={`fixed right-6 bottom-24 z-50 w-[min(540px,calc(100vw-2rem))] h-[min(580px,calc(100vh-5.5rem))] ${hidden ? 'hidden' : ''}`}
        aria-hidden={hidden}
      >
        <ChatPanel
          variant="modal"
          moduleContext={moduleContext}
          onClose={onClose}
          surfaceActive={isOpen}
          modalDockHidden={dockHidden}
          className="shadow-2xl shadow-black/50"
        />
      </div>
    </>
  )
}
