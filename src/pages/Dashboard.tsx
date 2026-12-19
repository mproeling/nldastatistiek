import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ChevronRight,
  BarChart2,
  Dices,
  TrendingUp,
  FlaskConical,
  Swords,
  UsersRound,
  Loader2,
  Trophy,
  Info,
  FileQuestion,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import ProgressRing from '../components/ProgressRing'
import XpClaimButton from '../components/XpClaimButton'
import { useStudent } from '../context/StudentContext'
import { useLearningContent } from '../context/LearningContentContext'
import { use_leaderboard } from '../hooks/use_leaderboard'

const ICONS: Record<string, typeof BarChart2> = {
  BarChart2,
  Dices,
  TrendingUp,
  FlaskConical,
}

const SIDEBAR_CARD =
  'rounded-2xl border border-navy-700 bg-navy-900 p-5 shadow-sm shadow-black/20'
const SIDEBAR_HEAD = 'flex items-center gap-2 mb-4'
const SIDEBAR_ICON_WRAP =
  'rounded-lg bg-navy-800/90 p-1.5 border border-navy-600 shrink-0 text-gold'
const SIDEBAR_TITLE = 'text-xs font-semibold text-navy-400 uppercase tracking-wider'
const SIDEBAR_ACTION =
  'w-full inline-flex items-center justify-center gap-2 rounded-lg border border-navy-600 bg-navy-800/50 py-2.5 px-3 text-xs font-semibold text-navy-100 hover:bg-navy-800 hover:border-navy-500 transition-colors'

const BATTLE_XP_HINT =
  'Je kunt XP verdienen door een battle te winnen. Daarmee klim je sneller in niveau en op de ranglijst.'

function Battle_info_hint(): JSX.Element {
  const wrap_ref = useRef<HTMLDivElement>(null)
  const [open, set_open] = useState(false)
  const [hover, set_hover] = useState(false)
  const visible = open || hover

  useEffect(() => {
    if (!open) return
    const on_doc = (e: MouseEvent) => {
      if (!wrap_ref.current?.contains(e.target as Node)) set_open(false)
    }
    const on_key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') set_open(false)
    }
    document.addEventListener('mousedown', on_doc)
    document.addEventListener('keydown', on_key)
    return () => {
      document.removeEventListener('mousedown', on_doc)
      document.removeEventListener('keydown', on_key)
    }
  }, [open])

  return (
    <div
      ref={wrap_ref}
      className="relative shrink-0"
      onMouseEnter={() => set_hover(true)}
      onMouseLeave={() => set_hover(false)}
    >
      <button
        type="button"
        className="rounded-md p-1 text-navy-500 hover:bg-navy-800 hover:text-gold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/50"
        aria-expanded={open}
        aria-controls={visible ? 'battle-xp-hint' : undefined}
        onClick={() => set_open(v => !v)}
      >
        <Info size={16} className="shrink-0" aria-hidden />
        <span className="sr-only">Uitleg over XP en battles</span>
      </button>
      {visible ? (
        <div
          id="battle-xp-hint"
          role="region"
          aria-label="XP en battles"
          className="absolute z-20 top-full right-0 mt-1.5 w-[min(16rem,calc(100vw-2rem))] rounded-lg border border-navy-600 bg-navy-800 px-3 py-2 text-[11px] leading-snug text-navy-100 shadow-lg shadow-black/25"
        >
          {BATTLE_XP_HINT}
        </div>
      ) : null}
    </div>
  )
}

export default function Dashboard(): JSX.Element {
  const { student, progress, claimModuleXp } = useStudent()
  const { catalogModules: modules } = useLearningContent()
  const { entries, viewer, error: leaderboard_error, loading: leaderboard_loading } = use_leaderboard()
  const name = student?.name?.split(' ')[0] || 'student'

  const totalScore = modules.length
    ? Math.round(
        modules.reduce((s, m) => s + (progress[m.id]?.score ?? 0), 0) / modules.length
      )
    : 0

  const time = new Date().getHours()
  const greeting = time < 12 ? 'Goedemorgen' : time < 18 ? 'Goedemiddag' : 'Goedenavond'

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-7xl mx-auto px-4 pt-24 pb-12">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-navy-50">
            {greeting}, <span className="capitalize">{name}</span>!
          </h1>
          <p className="text-navy-400 mt-0.5">Klaar om statistiek te leren?</p>
        </div>

        <Link to="/oude-tentamens" className="card-hover mb-6 flex items-center justify-between gap-4 border-gold/30 bg-gold/5 group">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-gold/15 text-gold flex items-center justify-center shrink-0"><FileQuestion size={22} /></div>
            <div>
              <div className="font-semibold text-navy-50 group-hover:text-gold">Oefen met oude tentamens</div>
              <div className="text-sm text-navy-300">Deel 1 en 2 · eerst hints, daarna een AI-uitwerking</div>
            </div>
          </div>
          <ChevronRight className="text-gold shrink-0" size={20} />
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_17rem] gap-6 lg:items-start">
          <div className="space-y-6 min-w-0">
            <div className="card bg-gradient-to-r from-navy-900 to-navy-800 border-gold/20">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-gold uppercase tracking-wider mb-1">
                    Algemene voortgang
                  </div>
                  <div className="text-3xl font-bold text-navy-50">{totalScore}%</div>
                  <div className="text-sm text-navy-400 mt-0.5">
                    {Object.values(progress).filter(p => p?.completed).length} van {modules.length} modules afgerond
                  </div>
                </div>
                <div className="relative">
                  <ProgressRing score={totalScore} size={72} stroke={5} />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-sm font-bold text-gold">{totalScore}%</span>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div className="section-title">Modules</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {modules.map(m => {
                  const Icon = ICONS[m.icon || ''] || BarChart2
                  const moduleProgress = progress[m.id]?.score ?? 0
                  const pending_xp = progress[m.id]?.xp_pending_claim ?? 0

                  return (
                    <div key={m.id} className="relative">
                      <Link to={`/module/${m.id}`} className="card-hover group block">
                        <div className="flex items-start gap-3 mb-3">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${m.colorClass || 'text-gold border-gold/30 bg-gold/10'}`}
                          >
                            <Icon size={20} />
                          </div>
                          <div
                            className={`flex-1 min-w-0 ${pending_xp > 0 ? 'pr-[6.25rem] sm:pr-[6.75rem]' : ''}`}
                          >
                            <div className="font-semibold text-navy-50 mb-0.5 group-hover:text-gold transition-colors truncate">
                              {m.title}
                            </div>
                            {m.subtitle?.trim() ? (
                              <div className="text-xs text-gold/85 truncate mb-0.5">{m.subtitle.trim()}</div>
                            ) : null}
                            <div className="text-xs text-navy-400 truncate">{m.description}</div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between mt-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-16 bg-navy-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gold rounded-full transition-all"
                                style={{ width: `${moduleProgress}%` }}
                              />
                            </div>
                            <span className="text-xs text-navy-400">{moduleProgress}%</span>
                          </div>
                          <ChevronRight size={16} className="text-navy-500 group-hover:text-gold transition-colors" />
                        </div>
                      </Link>
                      {pending_xp > 0 ? (
                        <div className="absolute top-5 right-5 z-10">
                          <XpClaimButton
                            pendingXp={pending_xp}
                            onClaim={() => claimModuleXp(m.id)}
                          />
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className={SIDEBAR_CARD}>
              <div className={SIDEBAR_HEAD}>
                <div className={SIDEBAR_ICON_WRAP} aria-hidden>
                  <Trophy size={16} />
                </div>
                <span className={SIDEBAR_TITLE}>Jouw rang</span>
              </div>
              {leaderboard_loading ? (
                <div className="flex items-center gap-2 text-sm text-navy-500 py-4">
                  <Loader2 size={18} className="animate-spin text-gold shrink-0" aria-hidden />
                  Ranglijst laden…
                </div>
              ) : leaderboard_error ? (
                <p className="text-sm text-red-400/90">{leaderboard_error}</p>
              ) : viewer?.is_admin ? (
                <p className="text-sm text-navy-400">
                  Beheerders staan niet in de studentenranglijst ({viewer.total_students} studenten totaal).
                </p>
              ) : viewer ? (
                <div className="space-y-2">
                  <p className="text-3xl font-bold text-navy-50 tabular-nums">
                    {viewer.position}
                    <span className="text-base font-semibold text-navy-500"> / {viewer.total_students}</span>
                  </p>
                  <p className="text-xs text-navy-400">
                    {viewer.in_top_list ? 'Je staat in de top 100.' : 'Je staat onder de top 100; plaats telt ook.'}
                  </p>
                  {entries !== null ? (
                    <p className="text-xs text-navy-500">Toplijst nu: {entries.length} zichtbare plekken.</p>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-navy-500">Kon je positie niet ophalen.</p>
              )}
              <Link
                to="/ranglijst"
                className={`${SIDEBAR_ACTION} mt-4 text-gold hover:text-gold hover:border-gold/35 hover:bg-gold/5`}
              >
                Volledige ranglijst
                <ChevronRight size={14} aria-hidden />
              </Link>
            </div>

            <div className={SIDEBAR_CARD}>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2 min-w-0">
                  <div className={SIDEBAR_ICON_WRAP} aria-hidden>
                    <Swords size={16} />
                  </div>
                  <span className={SIDEBAR_TITLE}>Battles</span>
                </div>
                <Battle_info_hint />
              </div>
              <div className="flex flex-col gap-2">
                <Link to="/battle/1v1" className={SIDEBAR_ACTION}>
                  <Swords size={14} className="text-red-400 shrink-0" aria-hidden />
                  1 tegen 1
                </Link>
                <Link to="/battle/team" className={SIDEBAR_ACTION}>
                  <UsersRound size={14} className="text-sky-400 shrink-0" aria-hidden />
                  Team vs team
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
