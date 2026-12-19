import { Sparkles } from 'lucide-react'

/**
 * Compacte XP-indicator voor één leergeschiedenis-item (zelfde bedrag als server-toekenning).
 */
export default function LearningHistoryXpBadge ({
  xp,
  className = '',
  title = 'Ervaringspunten voor dit leerpunt',
}: {
  xp: number
  className?: string
  /** Optioneel voor context (bv. nog te claimen in admin-weergave). */
  title?: string
}): JSX.Element | null {
  if (xp <= 0) return null

  return (
    <span
      className={
        'inline-flex items-center gap-1 rounded-full border border-gold/50 bg-gradient-to-br from-gold/25 via-amber-500/15 to-navy-900/80 ' +
        'px-2.5 py-1 text-[11px] font-semibold tabular-nums text-amber-100 ' +
        'shadow-[inset_0_1px_0_rgba(250,204,21,0.2),0_1px_2px_rgba(0,0,0,0.25)] ' +
        className
      }
      title={title}
    >
      <Sparkles size={12} className="text-gold shrink-0 opacity-95" aria-hidden />
      +{xp} XP
    </span>
  )
}
