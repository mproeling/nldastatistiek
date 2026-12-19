import { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { fire_claim_confetti_at } from '../utils/fire_claim_confetti_dom'
import { play_claim_chime } from '../utils/play_claim_chime'

/** XP-claim CTA: compacte, moderne metallic pill; burst na claim. */
export default function XpClaimButton ({
  pendingXp,
  onClaim,
  className = '',
}: {
  pendingXp: number
  onClaim: () => Promise<boolean>
  className?: string
}): JSX.Element | null {
  const [animating, set_animating] = useState(false)
  const [show_claimed, set_show_claimed] = useState(false)
  const btn_ref = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (pendingXp > 0) set_show_claimed(false)
  }, [pendingXp])

  if (pendingXp <= 0 && !show_claimed) return null

  if (show_claimed) {
    return (
      <span
        className={
          'inline-flex items-center gap-1 rounded-full border border-emerald-400/25 ' +
          'bg-emerald-500/[0.12] px-2.5 py-1 text-emerald-200/95 text-[11px] font-semibold tracking-wide select-none ' +
          'backdrop-blur-sm ' +
          className
        }
        aria-live="polite"
      >
        <Sparkles size={11} className="shrink-0 text-emerald-400/90" aria-hidden />
        Geclaimed
      </span>
    )
  }

  return (
    <button
      ref={btn_ref}
      type="button"
      disabled={animating}
      onClick={async () => {
        if (pendingXp <= 0 || animating) return
        const el = btn_ref.current
        const r = el?.getBoundingClientRect()
        const cx = r && r.width > 0 ? r.left + r.width / 2 : window.innerWidth / 2
        const cy = r && r.height > 0 ? r.top + r.height / 2 : window.innerHeight / 2
        set_animating(true)
        try {
          const ok = await onClaim()
          if (!ok) return
          fire_claim_confetti_at(cx, cy)
          play_claim_chime()
          await new Promise((r) => setTimeout(r, 520))
          set_show_claimed(true)
        } finally {
          set_animating(false)
        }
      }}
      className={
        'group relative isolate overflow-hidden rounded-full ' +
        'border border-white/25 ' +
        'bg-gradient-to-br from-yellow-50 via-amber-100 to-amber-400 ' +
        'px-3 py-1.5 text-left ' +
        'animate-xp-claim-glow ' +
        'transition duration-200 ease-[cubic-bezier(0.33,1,0.68,1)] ' +
        'enabled:cursor-pointer enabled:active:translate-y-px enabled:active:scale-[0.98] ' +
        'enabled:hover:border-white/40 enabled:hover:brightness-[1.03] enabled:hover:scale-[1.02] ' +
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/80 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-950 ' +
        'disabled:cursor-wait disabled:opacity-75 ' +
        'touch-manipulation ' +
        className
      }
    >
      <span
        className="pointer-events-none absolute inset-x-0 top-0 h-[38%] rounded-t-[999px] bg-gradient-to-b from-white/55 to-transparent"
        aria-hidden
      />
      <span
        className="pointer-events-none absolute -left-1/4 top-0 h-full w-[42%] animate-xp-claim-shine bg-gradient-to-r from-transparent via-white/35 to-transparent opacity-80 mix-blend-overlay"
        aria-hidden
      />
      <span
        className={
          'relative z-10 flex items-center gap-1.5 whitespace-nowrap text-[11px] tabular-nums ' +
          'text-navy-900 ' +
          (animating ? 'animate-claim-burst' : '')
        }
      >
        <Sparkles
          size={13}
          className="shrink-0 opacity-90 text-amber-800/90 transition-transform duration-200 ease-out group-hover:scale-105 group-hover:rotate-6"
          aria-hidden
        />
        <span className="leading-none">
          <span className="font-semibold text-navy-800/90">Claim</span>{' '}
          <span className="font-bold tracking-tight">+{pendingXp} XP</span>
        </span>
      </span>
    </button>
  )
}
