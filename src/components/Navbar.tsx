import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  MessageSquare,
  Settings,
  LogOut,
  NotebookPen,
  TrendingUp,
  Users,
  FileQuestion,
} from 'lucide-react'
import { DefensieLogoMark } from './DefensieLogoMark'
import { RankInsignia } from './RankInsignia'
import NavbarNotificationBell from './NavbarNotificationBell'
import { useStudent } from '../context/StudentContext'

type NavItem = {
  path: string
  icon: typeof LayoutDashboard
  label: string
  adminOnly?: boolean
}

const NAV_ITEMS_BASE: NavItem[] = [
  { path: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/tutor', icon: MessageSquare, label: 'Aton' },
  { path: '/oude-tentamens', icon: FileQuestion, label: 'Oude tentamens' },
  { path: '/content', icon: NotebookPen, label: 'Modules', adminOnly: true },
  { path: '/admin/students', icon: Users, label: 'Studenten', adminOnly: true },
]

export default function Navbar(): JSX.Element {
  const { student, logout, isAdmin } = useStudent()
  const nav_items = NAV_ITEMS_BASE.filter(i => !i.adminOnly || isAdmin)
  const location = useLocation()
  const navigate = useNavigate()
  const [profileOpen, setProfileOpen] = useState(false)
  const [notifMenuOpen, setNotifMenuOpen] = useState(false)
  const [rankMenuOpen, setRankMenuOpen] = useState(false)
  const profileWrapRef = useRef<HTMLDivElement>(null)
  const notifWrapRef = useRef<HTMLDivElement>(null)
  const rankMenuWrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node
      const in_profile = profileWrapRef.current?.contains(target) ?? false
      const in_notif = notifWrapRef.current?.contains(target) ?? false
      const in_rank = rankMenuWrapRef.current?.contains(target) ?? false
      if (!in_profile && !in_notif && !in_rank) {
        setProfileOpen(false)
        setNotifMenuOpen(false)
        setRankMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocMouseDown)
    return () => document.removeEventListener('mousedown', onDocMouseDown)
  }, [])

  const handleLogout = () => {
    setProfileOpen(false)
    setNotifMenuOpen(false)
    setRankMenuOpen(false)
    logout()
    navigate('/')
  }

  const initials = student?.name
    ? student.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
    : '?'

  const display_level = student?.level ?? 1

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-navy-900/95 backdrop-blur border-b border-navy-700">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        <Link to="/dashboard" className="flex items-center gap-0.5 group min-w-0">
          <DefensieLogoMark size="sm" />
          <div className="flex flex-col leading-none min-w-0 pl-0.5">
            <span className="text-xs font-semibold text-gold tracking-widest">DSCE</span>
            <span className="text-sm font-bold text-navy-50">Statistiekhulp</span>
          </div>
        </Link>

        <div className="flex items-center gap-1">
          {nav_items.map(({ path, icon: Icon, label }) => {
            const active = location.pathname === path || (path !== '/dashboard' && location.pathname.startsWith(path))
            return (
              <Link
                key={path}
                to={path}
                aria-label={label}
                title={label}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                  active
                    ? 'bg-gold/20 text-gold border border-gold/30'
                    : 'text-navy-300 hover:text-navy-50 hover:bg-navy-800'
                }`}
              >
                <Icon size={15} />
                <span className="hidden sm:inline">{label}</span>
              </Link>
            )
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
        <div ref={notifWrapRef}>
          <NavbarNotificationBell
            menuOpen={notifMenuOpen}
            onToggle={() => {
              setNotifMenuOpen(v => !v)
              setProfileOpen(false)
              setRankMenuOpen(false)
            }}
            onClose={() => setNotifMenuOpen(false)}
          />
        </div>

        <div className="flex items-center rounded-lg">
          <div className="relative" ref={profileWrapRef}>
            <button
              type="button"
              onClick={() => {
                setProfileOpen(v => !v)
                setNotifMenuOpen(false)
                setRankMenuOpen(false)
              }}
              aria-expanded={profileOpen}
              aria-haspopup="menu"
              aria-label={`Profielmenu, ${student?.name ?? 'student'}`}
              className="flex items-center gap-2 rounded-l-lg pl-1 pr-2 py-1.5 hover:bg-navy-800/80 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
            >
              <div className="w-8 h-8 rounded-full bg-gold/20 border border-gold/40 flex items-center justify-center shrink-0">
                <span className="text-xs font-bold text-gold">{initials}</span>
              </div>
              <span className="hidden sm:block text-xs font-semibold text-navy-50">
                {student?.name?.split(' ')[0] || 'Student'}
              </span>
            </button>

            {profileOpen && (
              <div
                className="absolute right-0 top-full mt-1.5 z-[100] min-w-[200px] rounded-xl border border-navy-700 bg-navy-900 py-1 shadow-lg"
                role="menu"
              >
                <Link
                  to="/settings"
                  role="menuitem"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 px-3 py-2.5 text-sm text-navy-200 hover:bg-navy-800 hover:text-navy-50"
                >
                  <Settings size={16} className="text-navy-400" />
                  Instellingen
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-navy-200 hover:bg-red-500/15 hover:text-red-300"
                >
                  <LogOut size={16} className="text-navy-400" />
                  Uitloggen
                </button>
            </div>
          )}
          </div>

          <div className="relative" ref={rankMenuWrapRef}>
            <button
              type="button"
              title={`Progressie — niveau ${display_level}`}
              onClick={() => {
                setRankMenuOpen(v => !v)
                setProfileOpen(false)
                setNotifMenuOpen(false)
              }}
              aria-expanded={rankMenuOpen}
              aria-haspopup="menu"
              aria-label={`Rangmenu, niveau ${display_level}`}
              className="inline-flex flex-col items-center gap-0.5 pl-2 pr-2 py-1.5 ml-0.5 sm:ml-1 border-l border-navy-600 rounded-r-lg hover:bg-navy-800/80 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
            >
              <RankInsignia level={display_level} className="shrink-0 drop-shadow-[0_0_4px_rgba(56,189,248,0.35)]" />
              <span className="text-xs font-bold text-gold tabular-nums leading-none">{display_level}</span>
            </button>

            {rankMenuOpen && (
              <div
                className="absolute right-0 top-full mt-1.5 z-[100] min-w-[200px] rounded-xl border border-navy-700 bg-navy-900 py-1 shadow-lg"
                role="menu"
              >
                <Link
                  to="/progressie"
                  role="menuitem"
                  onClick={() => {
                    setRankMenuOpen(false)
                    setProfileOpen(false)
                    setNotifMenuOpen(false)
                  }}
                  className="flex items-center gap-2 px-3 py-2.5 text-sm text-navy-200 hover:bg-navy-800 hover:text-navy-50"
                >
                  <TrendingUp size={16} className="text-navy-400" />
                  Progressie
                </Link>
                <Link
                  to="/ranglijst"
                  role="menuitem"
                  onClick={() => {
                    setRankMenuOpen(false)
                    setProfileOpen(false)
                    setNotifMenuOpen(false)
                  }}
                  className="flex items-center gap-2 px-3 py-2.5 text-sm text-navy-200 hover:bg-navy-800 hover:text-navy-50"
                >
                  <Users size={16} className="text-navy-400" />
                  Ranglijst
                </Link>
              </div>
            )}
          </div>
        </div>
        </div>
      </div>
    </nav>
  )
}
