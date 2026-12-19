import { useState, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Mail, Lock, Eye, EyeOff, ArrowRight, BookOpen, User } from 'lucide-react'
import { DefensieLogoMark } from '../components/DefensieLogoMark'
import { useStudent } from '../context/StudentContext'

const FEATURES = [
  { icon: '🎯', text: 'Gepersonaliseerde uitleg op jouw niveau' },
  { icon: '📊', text: 'Voortgangsanalyse per statistiekmodule' },
  { icon: '🤖', text: 'Aton (AI-tutor) beschikbaar 24/7' },
  { icon: '⚡', text: 'Adaptieve oefentoetsen met directe feedback' },
]

export default function Login(): JSX.Element {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { login, register } = useStudent()
  const navigate = useNavigate()

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')

    if (!email || !password) { setError('Vul alle velden in.'); return }
    if (mode === 'register' && !name.trim()) { setError('Vul je naam in.'); return }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('Ongeldig e-mailadres.'); return }
    if (password.length < 8) { setError('Wachtwoord moet minimaal 8 tekens zijn.'); return }

    setLoading(true)

    if (mode === 'register') {
      const err = await register(email, password, name.trim())
      if (err) { setError(err); setLoading(false); return }
      navigate('/onboarding')
    } else {
      const err = await login(email, password)
      if (err) { setError(err); setLoading(false); return }
      navigate('/dashboard')
    }

    setLoading(false)
  }

  return (
    <div className="min-h-screen flex">
      {/* Left panel */}
      <div className="hidden lg:flex flex-col justify-between w-1/2 bg-navy-900 border-r border-navy-700 p-12">
        <div className="flex items-center gap-0.5 min-w-0">
          <DefensieLogoMark size="lg" />
          <div className="min-w-0 pl-0.5">
            <div className="text-xs font-semibold text-gold tracking-widest">DSCE</div>
            <div className="text-base font-bold text-navy-50">Statistiekhulp</div>
          </div>
        </div>

        <div className="space-y-8">
          <div>
            <div className="text-4xl font-bold text-navy-50 leading-tight mb-4">
              Jouw persoonlijke tutor:<br />
              <span className="text-gold">Aton</span>
            </div>
            <p className="text-navy-300 text-lg leading-relaxed">
              Een adaptief leerplatform dat zich aanpast aan jouw leerstijl, tempo en kennisniveau.
            </p>
          </div>

          <div className="space-y-4">
            {FEATURES.map(({ icon, text }, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="text-xl">{icon}</span>
                <span className="text-navy-200">{text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 p-4 bg-navy-800 rounded-xl border border-navy-700">
          <BookOpen size={18} className="text-gold shrink-0" />
          <p className="text-sm text-navy-300">
            <span className="text-navy-100 font-medium">DSCE - Data Science Centre of Excellence</span>
            <br />Statistiekondersteuning voor eerstejaars studenten
          </p>
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="flex lg:hidden items-center gap-0.5 mb-8 min-w-0">
            <DefensieLogoMark size="md" />
            <div className="min-w-0 pl-0.5">
              <div className="text-xs font-semibold text-gold tracking-widest">DSCE</div>
              <div className="text-sm font-bold text-navy-50">Statistiekhulp</div>
            </div>
          </div>

          <h1 className="text-2xl font-bold text-navy-50 mb-1">
            {mode === 'login' ? 'Welkom terug' : 'Account aanmaken'}
          </h1>

          {/* Mode toggle */}
          <div className="flex bg-navy-800 rounded-xl p-1 mb-6 border border-navy-700">
            {(['login', 'register'] as const).map(m => (
              <button
                key={m}
                onClick={() => { setMode(m); setError('') }}
                className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
                  mode === m ? 'bg-gold text-navy-950' : 'text-navy-400 hover:text-navy-200'
                }`}
              >
                {m === 'login' ? 'Inloggen' : 'Registreren'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="text-sm font-medium text-navy-300 mb-1.5 block">Naam</label>
                <div className="relative">
                  <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-navy-400" />
                  <input
                    type="text"
                    className="input pl-10"
                    placeholder="Jan de Vries"
                    value={name}
                    onChange={e => setName(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div>
              <label className="text-sm font-medium text-navy-300 mb-1.5 block">E-mailadres</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-navy-400" />
                <input
                  type="email"
                  className="input pl-10"
                  placeholder="student@mindef.nl"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-navy-300 mb-1.5 block">Wachtwoord</label>
              <div className="relative">
                <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-navy-400" />
                <input
                  type={showPass ? 'text' : 'password'}
                  className="input pl-10 pr-10"
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-navy-400 hover:text-navy-200"
                  onClick={() => setShowPass(p => !p)}
                >
                  {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="text-red-400 text-sm bg-red-400/10 border border-red-400/30 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full btn-primary justify-center py-3 disabled:opacity-50"
            >
              {loading ? 'Even geduld...' : <><ArrowRight size={16} /> {mode === 'login' ? 'Inloggen' : 'Account aanmaken'}</>}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
