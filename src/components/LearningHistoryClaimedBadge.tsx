import { Check } from 'lucide-react'

/** Geclaimd badge — clean pill with checkmark, matches modern sleek aesthetic. */
export default function LearningHistoryClaimedBadge ({
  claimedAt = null,
  className = '',
}: {
  claimedAt?: string | null
  className?: string
}): JSX.Element {
  const title =
    claimedAt && claimedAt.trim().length > 0
      ? `Geclaimed op ${new Date(claimedAt).toLocaleString('nl-NL')}`
      : 'Geclaimed'

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300 select-none ${className}`}
      title={title}
      aria-label={title}
    >
      <Check size={10} strokeWidth={2.5} className="shrink-0 text-emerald-400" aria-hidden />
      <span>Geclaimed</span>
    </span>
  )
}
