/** Gedeelde context zodat browsers na de tweede klik niet opnieuw hoeven op te starten. */
let shared_audio_context: AudioContext | null = null

function get_shared_audio_context (): AudioContext | null {
  if (typeof window === 'undefined') return null
  const win = window as Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext }
  const Ctor = win.AudioContext ?? win.webkitAudioContext
  if (!Ctor) return null
  if (!shared_audio_context || shared_audio_context.state === 'closed') {
    shared_audio_context = new Ctor()
  }
  return shared_audio_context
}

/**
 * Kort, licht D-fa#-la-arpeggio voor een succes‑claim.
 * Geen audiobestanden; `prefers-reduced-motion` = geen geluid (samengevat met confetti).
 */
export function play_claim_chime (): void {
  if (typeof window === 'undefined') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const ctx = get_shared_audio_context()
  if (!ctx) return

  void (async () => {
    try {
      if (ctx.state === 'suspended') await ctx.resume()
    } catch {
      return
    }

    const master = ctx.createGain()
    master.gain.value = 0.11
    master.connect(ctx.destination)

    const t0 = ctx.currentTime
    /** D5, F#5, A5 — kort opeenvolgend, zachte aanzet en fade */
    const notes: { f: number; delay: number }[] = [
      { f: 587.33, delay: 0 },
      { f: 739.99, delay: 0.052 },
      { f: 880.0, delay: 0.104 },
    ]

    for (const { f, delay } of notes) {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = f
      const start = t0 + delay
      g.gain.setValueAtTime(0.0001, start)
      g.gain.exponentialRampToValueAtTime(0.32, start + 0.014)
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
      osc.connect(g)
      g.connect(master)
      osc.start(start)
      osc.stop(start + 0.2)
    }
  })()
}
