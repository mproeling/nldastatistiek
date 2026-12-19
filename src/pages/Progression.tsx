import Navbar from '../components/Navbar'
import { RankInsignia, clamp_rank_tier, rank_label_for_tier } from '../components/RankInsignia'
import { NL_LANDMACHT_RANK_STEPS } from '../data/nl_landmacht_ranks'
import { XP_MAX_LEVEL, XP_MIN_FOR_LEVEL } from '../data/xp_thresholds'
import { useStudent } from '../context/StudentContext'
import LearningHistorySection from '../components/LearningHistorySection'

export default function Progression(): JSX.Element {
  const { student } = useStudent()
  const level = student?.level ?? 1
  const xp_total = student?.xpTotal ?? 0
  const tier = clamp_rank_tier(level)

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-5xl mx-auto px-4 pt-24 pb-16">
        <h1 className="text-2xl font-bold text-navy-50 mb-8">Progressie</h1>

        <div className="space-y-10">
          <div className="rounded-xl border border-navy-700 bg-navy-900/85 p-8 flex flex-col sm:flex-row sm:items-center gap-8">
            <div className="scale-[2.25] origin-center py-4 mx-auto sm:mx-0 shrink-0">
              <RankInsignia
                level={level}
                className="shrink-0 drop-shadow-[0_0_8px_rgba(56,189,248,0.35)]"
              />
            </div>
            <dl className="w-full grid grid-cols-2 gap-3 text-sm sm:max-w-sm">
              <dt className="text-navy-500">Niveau</dt>
              <dd className="text-navy-50 font-semibold tabular-nums text-right">{level}</dd>
              <dt className="text-navy-500">Rang (KL)</dt>
              <dd className="text-navy-50 font-semibold text-right leading-snug">{rank_label_for_tier(level)}</dd>
              <dt className="text-navy-500">Totaal XP</dt>
              <dd className="text-navy-50 font-semibold tabular-nums text-right">{xp_total}</dd>
            </dl>
          </div>

          <section aria-labelledby="all-levels-heading">
            <h2 id="all-levels-heading" className="text-lg font-semibold text-navy-50 mb-4">
              All levels
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-5 gap-3">
              {NL_LANDMACHT_RANK_STEPS.map(step => {
                const L = step.game_level
                const is_current = L === tier
                const floor = XP_MIN_FOR_LEVEL[L] ?? 0
                const next_floor = L < XP_MAX_LEVEL ? XP_MIN_FOR_LEVEL[L + 1] : undefined
                const xp_band_label =
                  next_floor !== undefined ? `${floor}–${next_floor - 1} XP` : `${floor}+ XP`
                return (
                  <div
                    key={step.commons_filename}
                    className={`rounded-lg border flex flex-col items-center gap-1.5 p-3 transition-colors min-w-0 w-full ${
                      is_current
                        ? 'border-gold/60 bg-gold/10 ring-1 ring-gold/40'
                        : 'border-navy-700 bg-navy-900/60 hover:border-navy-600'
                    }`}
                  >
                    <RankInsignia
                      level={L}
                      width={40}
                      height={52}
                      className={`shrink-0 ${is_current ? 'drop-shadow-[0_0_6px_rgba(250,204,21,0.25)]' : 'opacity-95'}`}
                    />
                    <span className="text-[10px] font-bold text-gold tabular-nums">Niveau {L}</span>
                    <span
                      className="text-[9px] sm:text-[10px] font-medium tabular-nums text-navy-400 text-center leading-tight"
                      title="Totaal-XP range om dit niveau te zijn"
                    >
                      {xp_band_label}
                    </span>
                    <span
                      className="text-[10px] sm:text-[11px] font-medium text-center text-navy-100 whitespace-nowrap truncate max-w-full"
                      title={step.name_progression}
                    >
                      {step.name_progression}
                    </span>
                  </div>
                )
              })}
            </div>
          </section>

          <LearningHistorySection variant="progress" />
        </div>
      </div>
    </div>
  )
}
