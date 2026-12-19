import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import Navbar from '../components/Navbar'
import { RankInsignia } from '../components/RankInsignia'
import { use_leaderboard } from '../hooks/use_leaderboard'
import { useStudent } from '../context/StudentContext'

export default function Leaderboard(): JSX.Element {
  const { student } = useStudent()
  const my_id = student ? Number(student.id) : null
  const { entries, viewer, error, loading } = use_leaderboard()

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-5xl mx-auto px-4 pt-24 pb-16">
        <nav className="text-xs text-navy-500 mb-2">
          <Link to="/dashboard" className="hover:text-gold">
            Dashboard
          </Link>
          <span className="mx-1.5">/</span>
          <span className="text-navy-400">Ranglijst</span>
        </nav>
        <h1 className="text-2xl font-bold text-navy-50 mb-2">Ranglijst</h1>
        <p className="text-sm text-navy-400 mb-6 max-w-2xl">
          Studenten op niveau en totale XP. Top 100 wordt getoond; jouw echte plaats telt alle studenten mee. XP-drempels
          per niveau staan op <Link to="/progressie" className="text-gold hover:underline">Progressie</Link>.
        </p>

        {viewer?.is_admin && (
          <p className="text-sm text-navy-400 mb-4">
            Als beheerder verschijn je niet in deze lijst. Er worden alleen studentaccounts gerangschikt.
          </p>
        )}
        {viewer && !viewer.is_admin && (
          <p className="text-sm text-navy-400 mb-4">
            Jouw plek:{' '}
            <span className="text-navy-100 font-semibold tabular-nums">{viewer.position}</span>
            {' van '}
            <span className="text-navy-100 font-semibold tabular-nums">{viewer.total_students}</span> studenten
            {!viewer.in_top_list ? ' — je staat buiten de top 100 maar je positie hierboven klopt.' : ''}
          </p>
        )}

        {error && (
          <p className="text-sm text-red-400/90 mb-4" role="alert">
            {error}
          </p>
        )}

        {loading && (
          <div className="flex items-center gap-2 text-sm text-navy-500 py-8">
            <Loader2 className="w-5 h-5 animate-spin text-gold" aria-hidden />
            Ranglijst laden…
          </div>
        )}

        {!loading && entries && entries.length === 0 && !error && (
          <p className="text-sm text-navy-500 py-8">Nog geen studentenaccounts om te tonen.</p>
        )}

        {!loading && entries && entries.length > 0 && (
          <div className="rounded-xl border border-navy-700 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-navy-800/90 text-left text-navy-400 text-xs uppercase tracking-wide">
                    <th className="px-4 py-3 font-semibold tabular-nums w-14">#</th>
                    <th className="px-4 py-3 font-semibold">Naam</th>
                    <th className="px-4 py-3 font-semibold text-right tabular-nums">Niveau</th>
                    <th className="px-4 py-3 font-semibold text-right tabular-nums">XP</th>
                    <th className="hidden sm:table-cell px-4 py-3 font-semibold text-center w-28">Embleem</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map(row => {
                    const is_you = my_id !== null && row.user_id === my_id
                    return (
                      <tr
                        key={row.user_id}
                        className={`border-t border-navy-700 ${is_you ? 'bg-gold/10' : 'hover:bg-navy-800/40'}`}
                      >
                        <td className="px-4 py-2.5 text-navy-300 tabular-nums">{row.position}</td>
                        <td className="px-4 py-2.5 text-navy-100 font-medium">
                          {row.name}
                          {is_you && (
                            <span className="ml-2 text-[10px] font-semibold uppercase text-gold/90">
                              Jij
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-navy-200">{row.level}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-navy-200">{row.xp_total}</td>
                        <td className="hidden sm:table-cell px-4 py-1.5 align-middle">
                          <div className="flex justify-center [&_svg]:opacity-95">
                            <RankInsignia level={row.level} width={22} height={29} />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
