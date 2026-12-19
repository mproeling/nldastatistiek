import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, ChevronLeft, Eye, BookOpen, Headphones, Hand } from 'lucide-react'
import { DefensieLogoMark } from '../components/DefensieLogoMark'
import { useStudent } from '../context/StudentContext'
import type { LearningStyle } from '../types'

const LEARNING_STYLES: { id: LearningStyle; icon: typeof Eye; label: string; desc: string }[] = [
  { id: 'visual', icon: Eye, label: 'Visueel', desc: 'Grafieken, schema\'s en diagrammen' },
  { id: 'reading', icon: BookOpen, label: 'Lezen/schrijven', desc: 'Tekst, aantekeningen en samenvatting' },
  { id: 'auditory', icon: Headphones, label: 'Auditief', desc: 'Uitleg, discussie en herhaling' },
  { id: 'kinesthetic', icon: Hand, label: 'Kinesthetisch', desc: 'Oefeningen en hands-on leren' },
]

const TOPICS = ['Gemiddelde & mediaan', 'Standaarddeviatie', 'Kansrekening', 'Normale verdeling', 'Hypothesetoetsing', 'Variantie']

const STEPS = ['Welkom', 'Leerstijl', 'Voorkeuren', 'Moeilijke onderwerpen', 'Aton configureren']

interface Profile {
  learningStyle: LearningStyle | ''
  timePerDay: string
  hintMode: 'hints' | 'direct'
  difficultTopics: string[]
}

export default function Onboarding(): JSX.Element {
  const { student, completeOnboarding } = useStudent()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [profile, setProfile] = useState<Profile>({
    learningStyle: '',
    timePerDay: '30',
    hintMode: 'hints',
    difficultTopics: [],
  })
  const [configuring, setConfiguring] = useState(false)
  const [configDone, setConfigDone] = useState(false)

  const name = student?.name?.split(' ')[0] || 'student'

  const toggleTopic = (t: string) => {
    setProfile(p => ({
      ...p,
      difficultTopics: p.difficultTopics.includes(t)
        ? p.difficultTopics.filter(x => x !== t)
        : [...p.difficultTopics, t],
    }))
  }

  const canNext = () => {
    if (step === 1) return !!profile.learningStyle
    return true
  }

  const handleNext = async () => {
    if (step < STEPS.length - 1) {
      setStep(s => s + 1)
      if (step === 3) {
        setConfiguring(true)
        await new Promise(r => setTimeout(r, 2800))
        setConfiguring(false)
        setConfigDone(true)
      }
    }
  }

  const handleFinish = () => {
    completeOnboarding({
      learningStyle: profile.learningStyle as LearningStyle,
      studyTimePerDay: parseInt(profile.timePerDay),
      explanationMode: profile.hintMode,
      difficultTopics: profile.difficultTopics,
    })
    navigate('/dashboard')
  }

  const progress = ((step + 1) / STEPS.length) * 100

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-lg">
        <div className="flex items-center gap-0.5 mb-8 min-w-0">
          <DefensieLogoMark size="lg" />
          <div className="min-w-0 pl-0.5">
            <div className="text-xs font-semibold text-gold tracking-widest">DSCE</div>
            <div className="text-sm font-bold text-navy-50">Statistiekhulp</div>
          </div>
        </div>

        <div className="mb-8">
          <div className="flex justify-between text-xs text-navy-400 mb-2">
            <span>Stap {step + 1} van {STEPS.length}</span>
            <span>{STEPS[step]}</span>
          </div>
          <div className="h-1.5 bg-navy-800 rounded-full overflow-hidden">
            <div className="h-full bg-gold rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="card min-h-[340px]">
          {step === 0 && (
            <div className="h-full flex flex-col justify-between">
              <div>
                <div className="text-2xl font-bold text-navy-50 mb-2">Hoi {name}!</div>
                <p className="text-navy-300 mb-6">
                  Ik ga een paar vragen stellen om <span className="text-gold font-medium">Aton</span> op jouw leerstijl af te stemmen.
                </p>
                <div className="space-y-3">
                  {['Jouw leerstijl begrijpen', 'Uitlegstijl afstemmen op jou', 'Moeilijke onderwerpen identificeren'].map((item, i) => (
                    <div key={i} className="flex items-center gap-3 text-navy-200">
                      <div className="w-6 h-6 rounded-full bg-gold/20 border border-gold/40 flex items-center justify-center shrink-0">
                        <span className="text-xs font-bold text-gold">{i + 1}</span>
                      </div>
                      {item}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div>
              <div className="text-lg font-semibold text-navy-50 mb-1">Wat is jouw favoriete manier om nieuwe stof te leren?</div>
              <p className="text-sm text-navy-400 mb-5">Kies de leerstijl die het beste bij jou past.</p>
              <div className="grid grid-cols-2 gap-3">
                {LEARNING_STYLES.map(({ id, icon: Icon, label, desc }) => (
                  <button
                    key={id}
                    onClick={() => setProfile(p => ({ ...p, learningStyle: id }))}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      profile.learningStyle === id
                        ? 'border-gold bg-gold/10 text-navy-50'
                        : 'border-navy-700 bg-navy-800/50 text-navy-300 hover:border-navy-500 hover:text-navy-200'
                    }`}
                  >
                    <Icon size={20} className={profile.learningStyle === id ? 'text-gold mb-2' : 'text-navy-400 mb-2'} />
                    <div className="font-semibold text-sm">{label}</div>
                    <div className="text-xs mt-0.5 opacity-70">{desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <div className="text-lg font-semibold text-navy-50 mb-4">Stel je voorkeuren in</div>
                <div className="space-y-5">
                  <div>
                    <label className="text-sm font-medium text-navy-300 block mb-2">Hoeveel minuten per dag wil je oefenen?</label>
                    <div className="flex gap-2">
                      {['15', '30', '45', '60'].map(t => (
                        <button
                          key={t}
                          onClick={() => setProfile(p => ({ ...p, timePerDay: t }))}
                          className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-all ${
                            profile.timePerDay === t ? 'border-gold bg-gold/10 text-gold' : 'border-navy-700 text-navy-400 hover:border-navy-500'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <div className="text-lg font-semibold text-navy-50 mb-1">Welke onderwerpen vind je moeilijk?</div>
              <p className="text-sm text-navy-400 mb-4">Selecteer alles wat van toepassing is.</p>
              <div className="flex flex-wrap gap-2">
                {TOPICS.map(t => (
                  <button
                    key={t}
                    onClick={() => toggleTopic(t)}
                    className={`px-3 py-1.5 rounded-full text-sm border transition-all ${
                      profile.difficultTopics.includes(t)
                        ? 'border-gold bg-gold/15 text-gold'
                        : 'border-navy-700 text-navy-400 hover:border-navy-500 hover:text-navy-200'
                    }`}
                  >
                    {profile.difficultTopics.includes(t) && 'v '}{t}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="h-full flex flex-col items-center justify-center text-center">
              {configuring ? (
                <div className="space-y-4">
                  <div className="text-lg font-semibold text-navy-50">Aton configureren...</div>
                  <div className="text-sm text-navy-400">Even geduld...</div>
                </div>
              ) : configDone ? (
                <div className="space-y-4">
                  <div className="text-xl font-bold text-navy-50">Aton is klaar!</div>
                  <div className="p-4 bg-navy-800 rounded-xl border border-navy-700 text-left space-y-2">
                    <div className="text-xs font-semibold text-gold uppercase tracking-wider mb-3">Jouw Aton-instellingen</div>
                    <div className="text-sm text-navy-200"><span className="text-navy-400">Leerstijl:</span> <span className="capitalize">{profile.learningStyle}</span></div>
                    <div className="text-sm text-navy-200"><span className="text-navy-400">Studietijd:</span> {profile.timePerDay} min/dag</div>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex justify-between mt-6">
          <button
            onClick={() => setStep(s => s - 1)}
            disabled={step === 0}
            className="btn-secondary disabled:opacity-30"
          >
            <ChevronLeft size={16} /> Terug
          </button>

          {step < STEPS.length - 1 ? (
            <button
              onClick={handleNext}
              disabled={!canNext()}
              className="btn-primary disabled:opacity-50"
            >
              Volgende <ChevronRight size={16} />
            </button>
          ) : configDone ? (
            <button onClick={handleFinish} className="btn-primary">
              Start leren <ChevronRight size={16} />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
