/** Korte confetti-burst rond (cx, cy) in viewport-pixels; geen deps. Respecteert `prefers-reduced-motion`. */
export function fire_claim_confetti_at (cx: number, cy: number): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const layer = document.createElement('div')
  layer.setAttribute('aria-hidden', 'true')
  layer.style.cssText =
    'pointer-events:none;position:fixed;inset:0;z-index:2147483646;overflow:visible'

  const colors = [
    '#fef9c3',
    '#fde047',
    '#facc15',
    '#eab308',
    '#fcd34d',
    '#34d399',
    '#6ee7b7',
    '#fef08a',
    '#ffffff',
  ]

  const n = 56
  for (let i = 0; i < n; i++) {
    const bit = document.createElement('span')
    const angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.55
    const speed = 110 + Math.random() * 140
    const tx = Math.cos(angle) * speed
    const ty = Math.sin(angle) * speed - 28 - Math.random() * 38
    const rot = (Math.random() - 0.5) * 540
    const rounded = Math.random() > 0.4
    const w = rounded ? 4 + Math.random() * 5 : 6 + Math.random() * 6
    const h = rounded ? 4 + Math.random() * 5 : 3 + Math.random() * 4
    const bg = colors[Math.floor(Math.random() * colors.length)] ?? '#facc15'
    const left = cx - w / 2
    const top = cy - h / 2

    bit.style.cssText = [
      'position:absolute',
      `left:${left}px`,
      `top:${top}px`,
      `width:${w}px`,
      `height:${h}px`,
      `border-radius:${rounded ? '999px' : '2px'}`,
      `background:${bg}`,
      'opacity:1',
      'box-shadow:0 0 3px rgba(255,255,255,0.5)',
    ].join(';')

    const grav = 100 + Math.random() * 85
    bit.animate(
      [
        {
          transform: 'translate(0px,0px) rotate(0deg) scale(1)',
          opacity: 1,
        },
        {
          transform: `translate(${tx * 0.92}px,${ty * 0.92}px) rotate(${rot * 0.35}deg) scale(1)`,
          opacity: 1,
          offset: 0.32,
        },
        {
          transform: `translate(${tx}px,${ty + grav}px) rotate(${rot}deg) scale(0.2)`,
          opacity: 0,
        },
      ],
      {
        duration: 820 + Math.random() * 380,
        easing: 'cubic-bezier(0.22, 0.82, 0.38, 0.97)',
        fill: 'forwards',
      }
    )

    layer.appendChild(bit)
  }

  document.body.appendChild(layer)
  window.setTimeout(() => layer.remove(), 1600)
}

export function fire_claim_confetti_dom (origin_el: HTMLElement): void {
  const rect = origin_el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return
  fire_claim_confetti_at(rect.left + rect.width / 2, rect.top + rect.height / 2)
}
