import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Users, ChevronRight, Loader2 } from 'lucide-react'
import Navbar from '../components/Navbar'

type StudentRow = {
  id: number
  email: string
  name: string
  onboarded: boolean
  created_at: string
}

export default function AdminStudents(): JSX.Element {
  const [rows, setRows] = useState<StudentRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const token = localStorage.getItem('dsce_token')
    if (!token) {
      setError('Niet ingelogd')
      return
    }
    void (async () => {
      const res = await fetch('/api/admin/students', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) {
        setError((await res.json().catch(() => ({}))).error || 'Laden mislukt')
        return
      }
      setRows(await res.json())
    })()
  }, [])

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 pt-24 pb-16">
        <div className="flex items-center gap-2 mb-2">
          <Users size={22} className="text-gold" />
          <h1 className="text-2xl font-bold text-navy-50">Studenten</h1>
        </div>
        <p className="text-navy-400 text-sm mb-8">Kies een account om leerprofiel, voortgang en oefentoetsen te bekijken.</p>

        {error && (
          <div className="p-4 rounded-lg border border-red-400/30 bg-red-400/5 text-sm text-red-300">{error}</div>
        )}

        {rows === null && !error && (
          <div className="flex items-center gap-2 text-navy-400 text-sm">
            <Loader2 size={18} className="animate-spin" /> Bezig met laden…
          </div>
        )}

        {rows && rows.length === 0 && <p className="text-navy-400 text-sm">Nog geen studentaccounts.</p>}

        {rows && rows.length > 0 && (
          <ul className="space-y-2">
            {rows.map((r) => (
              <li key={r.id}>
                <Link
                  to={`/admin/students/${r.id}`}
                  className="card flex items-center justify-between gap-3 hover:border-gold/30 transition-colors"
                >
                  <div>
                    <div className="font-semibold text-navy-100">{r.name}</div>
                    <div className="text-xs text-navy-500">{r.email}</div>
                    {!r.onboarded && (
                      <span className="inline-block mt-1 text-xs text-amber-400">Onboarding niet afgerond</span>
                    )}
                  </div>
                  <ChevronRight size={18} className="text-navy-500 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
