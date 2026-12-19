type NormalPlot = { type: 'normal'; mean: number; sd: number; xLabel?: string }

export function StatPlot({ value }: { value: unknown }): JSX.Element | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Partial<NormalPlot>
  if (v.type !== 'normal' || typeof v.mean !== 'number' || typeof v.sd !== 'number' || !Number.isFinite(v.mean) || !Number.isFinite(v.sd) || v.sd <= 0) return null
  const mean = v.mean, sd = v.sd
  const left = 42, right = 598, base = 205, height = 145
  const x = (z: number) => left + (z + 3.5) / 7 * (right - left)
  const y = (z: number) => base - Math.exp(-z * z / 2) * height
  const points = (a: number, b: number) => Array.from({ length: 81 }, (_, i) => a + (b - a) * i / 80)
  const curve = points(-3.5, 3.5).map((z, i) => `${i ? 'L' : 'M'}${x(z).toFixed(1)},${y(z).toFixed(1)}`).join(' ')
  const area = (a: number, b: number) => `M${x(a)},${base} ` + points(a, b).map(z => `L${x(z).toFixed(1)},${y(z).toFixed(1)}`).join(' ') + ` L${x(b)},${base} Z`
  const fmt = (z: number) => Number((mean + z * sd).toFixed(2)).toLocaleString('nl-NL')
  return (
    <figure className="my-3 rounded-xl border border-gold/25 bg-navy-950/60 p-3 overflow-x-auto">
      <svg viewBox="0 0 640 265" role="img" aria-label={`Normale verdeling met gemiddelde ${fmt(0)} en standaarddeviatie ${sd}`} className="w-full min-w-[400px] h-auto">
        <title>Normale verdeling en grenswaarden</title>
        <desc>Gemiddelde {fmt(0)}; ongeveer 68 procent tussen {fmt(-1)} en {fmt(1)}, ongeveer 95 procent tussen {fmt(-2)} en {fmt(2)}.</desc>
        <path d={area(-2, 2)} fill="#d4af37" fillOpacity="0.13" />
        <path d={area(-1, 1)} fill="#d4af37" fillOpacity="0.27" />
        <path d={curve} fill="none" stroke="#f0c040" strokeWidth="3" />
        <line x1={left} y1={base} x2={right} y2={base} stroke="#94a3b8" strokeWidth="1.5" />
        {[-3,-2,-1,0,1,2,3].map(z => <g key={z}>
          <line x1={x(z)} y1={base} x2={x(z)} y2={y(z)} stroke="#94a3b8" strokeDasharray="4 4" opacity="0.65" />
          <text x={x(z)} y="225" textAnchor="middle" fill="#cbd5e1" fontSize="12">{fmt(z)}</text>
        </g>)}
        <text x="320" y="251" textAnchor="middle" fill="#cbd5e1" fontSize="13">{typeof v.xLabel === 'string' ? v.xLabel.slice(0, 60) : 'Waarde'}</text>
        <text x={x(0)} y="45" textAnchor="middle" fill="#f0c040" fontSize="13">gemiddelde</text>
      </svg>
      <figcaption className="text-xs text-navy-300 text-center mt-1">Donker goud: circa 68% (±1σ) · licht goud: circa 95% (±2σ)</figcaption>
    </figure>
  )
}
