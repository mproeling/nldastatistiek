import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useStudent } from './StudentContext'

export interface AtonChatMessage {
  id: number
  role: 'user' | 'assistant'
  content: string
}

export interface AtonContextTab {
  id: string
  label: string
  messages: AtonChatMessage[]
  sessionId: string
}

const STORAGE_VERSION = 1 as const

interface StoredPayload {
  v: typeof STORAGE_VERSION
  tabs: AtonContextTab[]
  active_tab_id: string | null
  next_tab_serial: number
}

function storage_key(user_id: string): string {
  return `dsce_aton_chat_v${STORAGE_VERSION}_${user_id}`
}

type AtonChatContextValue = {
  chat_restored: boolean
  tabs: AtonContextTab[]
  setTabs: React.Dispatch<React.SetStateAction<AtonContextTab[]>>
  active_tab_id: string | null
  set_active_tab_id: React.Dispatch<React.SetStateAction<string | null>>
  next_tab_serial: number
  set_next_tab_serial: React.Dispatch<React.SetStateAction<number>>
}

const AtonChatContext = createContext<AtonChatContextValue | null>(null)

export function AtonChatProvider({ children }: { children: ReactNode }): JSX.Element {
  const { student } = useStudent()
  const user_id = student?.id ?? null

  const [chat_restored, set_chat_restored] = useState(false)
  const [tabs, setTabs] = useState<AtonContextTab[]>([])
  const [active_tab_id, set_active_tab_id] = useState<string | null>(null)
  const [next_tab_serial, set_next_tab_serial] = useState(2)

  useEffect(() => {
    set_chat_restored(false)
    if (!user_id) {
      setTabs([])
      set_active_tab_id(null)
      set_next_tab_serial(2)
      set_chat_restored(true)
      return
    }

    try {
      const raw = localStorage.getItem(storage_key(user_id))
      if (raw) {
        const data = JSON.parse(raw) as StoredPayload
        if (
          data?.v === STORAGE_VERSION &&
          Array.isArray(data.tabs) &&
          data.tabs.length > 0
        ) {
          setTabs(data.tabs)
          set_active_tab_id(
            data.active_tab_id && data.tabs.some(t => t.id === data.active_tab_id)
              ? data.active_tab_id
              : data.tabs[0].id
          )
          set_next_tab_serial(
            typeof data.next_tab_serial === 'number' && data.next_tab_serial >= 2
              ? data.next_tab_serial
              : 2
          )
          set_chat_restored(true)
          return
        }
      }
    } catch {
      /* ignore corrupt storage */
    }

    setTabs([])
    set_active_tab_id(null)
    set_next_tab_serial(2)
    set_chat_restored(true)
  }, [user_id])

  useEffect(() => {
    if (!user_id || !chat_restored) return
    try {
      const payload: StoredPayload = {
        v: STORAGE_VERSION,
        tabs,
        active_tab_id,
        next_tab_serial,
      }
      localStorage.setItem(storage_key(user_id), JSON.stringify(payload))
    } catch {
      /* quota or private mode */
    }
  }, [user_id, chat_restored, tabs, active_tab_id, next_tab_serial])

  const value = useMemo(
    () => ({
      chat_restored,
      tabs,
      setTabs,
      active_tab_id,
      set_active_tab_id,
      next_tab_serial,
      set_next_tab_serial,
    }),
    [chat_restored, tabs, active_tab_id, next_tab_serial]
  )

  return <AtonChatContext.Provider value={value}>{children}</AtonChatContext.Provider>
}

export function useAtonChat(): AtonChatContextValue {
  const ctx = useContext(AtonChatContext)
  if (!ctx) throw new Error('useAtonChat must be used within AtonChatProvider')
  return ctx
}
