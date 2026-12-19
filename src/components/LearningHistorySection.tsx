import { useState, useEffect } from 'react'
import { History, X } from 'lucide-react'
import XpClaimButton from './XpClaimButton'
import LearningHistoryClaimedBadge from './LearningHistoryClaimedBadge'
import { useStudent } from '../context/StudentContext'
import { format_learning_entry } from '../utils/learningHistoryFormat'
import {
  learning_history_entry_claimed_at,
  learning_history_entry_is_claimed,
  xp_claim_amount_for_learning_history_entry as claimable_xp,
  xp_for_learning_history_entry,
} from '../utils/learningHistoryXp'

type Props = {
  /** 'progress' = inside /progressie page; 'settings' = inside /settings */
  variant?: 'progress' | 'settings'
  className?: string
}

export default function LearningHistorySection({
  variant = 'progress',
  className = '',
}: Props): JSX.Element {
  const { student, refresh_profile } = useStudent()
  const [deleting_index, set_deleting_index] = useState<number | null>(null)
  const [load_error, set_load_error] = useState<string | null>(null)

  const list = student?.learningHistory ?? []
  const is_admin = student?.role === 'admin'

  async function claim_xp(index: number) {
    const token = localStorage.getItem('dsce_token')
    if (!token) return
    try {
      const res = await fetch(`/api/auth/learning-history/${index}/claim-xp`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) await refresh_profile()
    } catch {
      // silent fail — button disabled state handles UX
    }
  }

  async function delete_entry(index: number) {
    const token = localStorage.getItem('dsce_token')
    if (!token) return
    set_load_error(null)
    set_deleting_index(index)
    try {
      const res = await fetch(`/api/auth/learning-history/${index}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) await refresh_profile()
      else {
        const data = await res.json().catch(() => ({}))
        set_load_error((data as { error?: string }).error || 'Verwijderen mislukt')
      }
    } catch {
      set_load_error('Kon geen verbinding maken met de server')
    } finally {
      set_deleting_index(null)
    }
  }

  const section_id = 'leergeschiedenis'

  return (
    <section id="leergeschiedenis" aria-labelledby={`${section_id}-heading`} className={className}>
      <div className="flex items-center gap-2 mb-3">
        <History size={18} className="text-gold shrink-0" aria-hidden />
        <h2
          id={`${section_id}-heading`}
          className="text-sm font-semibold text-gold uppercase tracking-wider"
        >
          Leergeschiedenis
        </h2>
      </div>

      {load_error && (
        <p className="text-xs text-red-400 mb-2">{load_error}</p>
      )}

      {list.length === 0 ? (
        <p className="text-sm text-navy-500 py-2">
          {variant === 'progress'
            ? 'Nog geen leerpunten opgeslagen.'
            : 'Nog geen leergeschiedenis opgeslagen.'}
        </p>
      ) : (
        <ul className="space-y-2 max-h-[min(24rem,50vh)] overflow-y-auto pr-1">
          {list.map((entry, i) => {
            const display_xp = xp_for_learning_history_entry(entry)
            const claimed = learning_history_entry_is_claimed(entry)
            const claimed_at = learning_history_entry_claimed_at(entry)
            const pending = claimable_xp(entry)

            return (
              <li
                key={i}
                className="flex flex-col gap-2 rounded-lg border border-navy-700 bg-navy-800/40 pl-3 pr-2 py-2.5 sm:flex-row sm:items-start sm:gap-3 text-sm text-navy-200"
              >
                <span className="flex-1 min-w-0 whitespace-pre-wrap break-words leading-relaxed">
                  {format_learning_entry(entry)}
                </span>
                <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end sm:pt-0.5">
                  {claimed ? (
                    <LearningHistoryClaimedBadge claimedAt={claimed_at} />
                  ) : pending > 0 ? (
                    <XpClaimButton pendingXp={pending} onClaim={() => claim_xp(i)} />
                  ) : null}
                  {is_admin && (
                    <button
                      type="button"
                      onClick={() => delete_entry(i)}
                      disabled={deleting_index === i}
                      className="p-1 rounded-md text-navy-500 hover:text-red-400 hover:bg-red-400/10 disabled:opacity-40 transition-colors"
                      title="Leerpunt verwijderen (beheerder)"
                      aria-label="Leerpunt verwijderen (beheerder)"
                    >
                      {deleting_index === i ? (
                        <span className="text-xs text-navy-400">…</span>
                      ) : (
                        <X size={16} strokeWidth={2} />
                      )}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}