import {
  NL_LANDMACHT_RANK_COUNT,
  NL_LANDMACHT_RANK_STEPS,
  nl_kl_commons_file_url,
} from '../data/nl_landmacht_ranks'

/** 1-based game-niveau → rang (gekap op KL-stappen). */
export function clamp_rank_tier(level: number): number {
  const l = Math.max(1, Math.floor(Number(level)))
  return Math.min(NL_LANDMACHT_RANK_COUNT, l)
}

export function rank_label_for_tier(tier: number): string {
  const t = clamp_rank_tier(tier)
  const row = NL_LANDMACHT_RANK_STEPS[t - 1]
  return row?.name_progression ?? NL_LANDMACHT_RANK_STEPS[0].name_progression
}

type RankInsigniaProps = {
  level: number
  className?: string
  /** Layoutbreedte (px). */
  width?: number
  /** Layouthoogte (px). */
  height?: number
}

/**
 * Rangonderscheidingsteken Koninklijke Landmacht (Commons SVG via Special:FilePath).
 */
export function RankInsignia({
  level,
  className = '',
  width = 19,
  height = 25,
}: RankInsigniaProps): JSX.Element {
  const tier = clamp_rank_tier(level)
  const row = NL_LANDMACHT_RANK_STEPS[tier - 1] ?? NL_LANDMACHT_RANK_STEPS[0]
  const label = row.name_progression
  const src = nl_kl_commons_file_url(row.commons_filename)

  return (
    <span
      role="img"
      aria-label={label}
      className={`inline-flex items-center justify-center align-middle ${className}`.trim()}
      style={{ width, height }}
    >
      <img
        src={src}
        alt=""
        aria-hidden
        className="max-w-full max-h-full w-auto h-auto object-contain pointer-events-none select-none"
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
      />
    </span>
  )
}
