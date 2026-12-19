import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { BarVisual, BoxplotVisual, LineVisual, PieVisual, ScatterVisual, VisualData } from '../types'

type Props = {
  visual: VisualData
  accentColor: string
}

/** Geeft het exacte staaflabel terug zodat de Recharts x-schaal de lijn tekent (discard bij mismatch). */
function resolve_bar_reference_x (atLabel: string, rows: { label: string }[]): string | undefined {
  const want = atLabel.trim()
  if (want.length === 0) return undefined
  const by_exact = rows.find((r) => r.label === atLabel)
  if (by_exact) return by_exact.label
  return rows.find((r) => String(r.label).trim() === want)?.label
}

const PIE_EXTRAS = ['#6b8cce', '#5fa87d', '#9b7ed9', '#c97a5c', '#4db6ac', '#e0a040']

function pie_cell_fill (i: number, accent: string): string {
  if (i === 0) return accent
  return PIE_EXTRAS[(i - 1) % PIE_EXTRAS.length]
}

export function ModuleVisualRenderer({ visual, accentColor }: Props): JSX.Element {
  if (visual.kind === 'bar') return <BarVisualView data={visual} accentColor={accentColor} />
  if (visual.kind === 'line') return <LineVisualView data={visual} accentColor={accentColor} />
  if (visual.kind === 'pie') return <PieVisualView data={visual} accentColor={accentColor} />
  if (visual.kind === 'scatter') return <ScatterVisualView data={visual} accentColor={accentColor} />
  return <BoxplotVisualView data={visual} accentColor={accentColor} />
}

function BarVisualView({ data, accentColor }: { data: BarVisual; accentColor: string }): JSX.Element {
  const rows = data.chartData
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows}>
          <XAxis
            dataKey="label"
            tick={{ fill: '#7a94c8', fontSize: 12 }}
            axisLine={{ stroke: '#2e4a94' }}
            tickLine={{ stroke: '#2e4a94' }}
          />
          <YAxis
            tick={{ fill: '#7a94c8', fontSize: 12 }}
            axisLine={{ stroke: '#2e4a94' }}
            tickLine={{ stroke: '#2e4a94' }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0d1b2a',
              border: '1px solid #1e3470',
              borderRadius: '8px',
              color: '#e8edf5',
            }}
          />
          <Bar dataKey="count" radius={[4, 4, 0, 0]}>
            {rows.map((_, i) => (
              <Cell key={`cell-${i}`} fill={accentColor} />
            ))}
          </Bar>
          {(data.referenceLines || []).map((rl, i) => {
            const x = resolve_bar_reference_x(rl.atLabel, rows)
            if (x === undefined) return null
            return (
              <ReferenceLine
                key={`${x}-${i}`}
                ifOverflow="visible"
                x={x}
                stroke={rl.color}
                strokeWidth={2}
                strokeDasharray="4 3"
                label={rl.label ? { value: rl.label, fill: '#b8c9e8', fontSize: 11 } : undefined}
              />
            )
          })}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function LineVisualView({ data, accentColor }: { data: LineVisual; accentColor: string }): JSX.Element {
  const rows = data.chartData
  if (rows.length === 0) {
    return <p className="text-sm text-navy-500">Geen lijn­data.</p>
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="#2e4a94" strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            tick={{ fill: '#7a94c8', fontSize: 12 }}
            axisLine={{ stroke: '#2e4a94' }}
            tickLine={{ stroke: '#2e4a94' }}
          />
          <YAxis
            tick={{ fill: '#7a94c8', fontSize: 12 }}
            axisLine={{ stroke: '#2e4a94' }}
            tickLine={{ stroke: '#2e4a94' }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0d1b2a',
              border: '1px solid #1e3470',
              borderRadius: '8px',
              color: '#e8edf5',
            }}
          />
          <Line
            type="monotone"
            dataKey="count"
            stroke={accentColor}
            strokeWidth={2}
            dot={{ fill: accentColor, r: 4 }}
            activeDot={{ r: 6 }}
            connectNulls
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function PieVisualView({ data, accentColor }: { data: PieVisual; accentColor: string }): JSX.Element {
  const rows = data.chartData.filter((r) => (Number(r.count) || 0) > 0)
  if (rows.length === 0) {
    return <p className="text-sm text-navy-500">Geen cirkel­data (voeg segmenten met waarde &gt; 0 toe).</p>
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={rows}
            dataKey="count"
            nameKey="label"
            cx="50%"
            cy="50%"
            innerRadius={0}
            outerRadius={90}
            paddingAngle={1}
            label={({ name, value }) => `${name}: ${value}`}
            labelLine={{ stroke: '#5c7299' }}
          >
            {rows.map((_, i) => (
              <Cell key={i} fill={pie_cell_fill(i, accentColor)} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              backgroundColor: '#0d1b2a',
              border: '1px solid #1e3470',
              borderRadius: '8px',
              color: '#e8edf5',
            }}
            formatter={(value: number) => [value, '']}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

function ScatterVisualView({ data, accentColor }: { data: ScatterVisual; accentColor: string }): JSX.Element {
  const pts = data.points.length ? data.points : [{ x: 0, y: 0 }]
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart data={pts} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
          <CartesianGrid stroke="#2e4a94" strokeDasharray="3 3" />
          <XAxis
            type="number"
            dataKey="x"
            name={data.xAxisLabel || 'x'}
            tick={{ fill: '#7a94c8', fontSize: 12 }}
            axisLine={{ stroke: '#2e4a94' }}
            label={data.xAxisLabel ? { value: data.xAxisLabel, position: 'bottom', fill: '#7a94c8', fontSize: 11 } : undefined}
          />
          <YAxis
            type="number"
            dataKey="y"
            name={data.yAxisLabel || 'y'}
            tick={{ fill: '#7a94c8', fontSize: 12 }}
            axisLine={{ stroke: '#2e4a94' }}
            label={data.yAxisLabel ? { value: data.yAxisLabel, angle: -90, position: 'insideLeft', fill: '#7a94c8', fontSize: 11 } : undefined}
          />
          <Tooltip
            cursor={{ strokeDasharray: '3 3' }}
            contentStyle={{
              backgroundColor: '#0d1b2a',
              border: '1px solid #1e3470',
              borderRadius: '8px',
              color: '#e8edf5',
            }}
          />
          <Scatter name="Data" data={pts} fill={accentColor} />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Eenvoudige boxplot: één doos per label, getekend in SVG. */
function BoxplotVisualView({ data, accentColor }: { data: BoxplotVisual; accentColor: string }): JSX.Element {
  const boxes = data.boxes
  if (boxes.length === 0) {
    return <p className="text-sm text-navy-500">Geen boxplot-data.</p>
  }
  const nums = boxes.flatMap((b) => [b.min, b.max, b.q1, b.q3, b.median])
  const yMin = Math.min(...nums)
  const yMax = Math.max(...nums)
  const span = yMax - yMin || 1
  const padL = 44
  const padR = 12
  const padT = 12
  const padB = 40
  const w = 420
  const h = 220
  const innerW = w - padL - padR
  const innerH = h - padT - padB
  const n = boxes.length
  const cellW = innerW / n
  const toY = (v: number) => padT + ((yMax - v) / span) * innerH
  return (
    <div className="w-full overflow-x-auto">
      <svg width={w} height={h} className="text-navy-200" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Boxplot">
        {data.yAxisLabel && (
          <text x={10} y={h / 2} fill="#7a94c8" fontSize={11} transform={`rotate(-90 10 ${h / 2})`} textAnchor="middle">
            {data.yAxisLabel}
          </text>
        )}
        {boxes.map((b, i) => {
          const cx = padL + (i + 0.5) * cellW
          const boxW = Math.min(cellW * 0.45, 40)
          const yMinW = toY(b.min)
          const yMaxW = toY(b.max)
          const yQ1 = toY(b.q1)
          const yQ3 = toY(b.q3)
          const yMed = toY(b.median)
          const top = Math.min(yQ1, yQ3)
          const bottom = Math.max(yQ1, yQ3)
          return (
            <g key={i}>
              <line x1={cx} x2={cx} y1={yMaxW} y2={yMinW} stroke={accentColor} strokeWidth={1.5} />
              <line x1={cx - 8} x2={cx + 8} y1={yMaxW} y2={yMaxW} stroke={accentColor} strokeWidth={1.5} />
              <line x1={cx - 8} x2={cx + 8} y1={yMinW} y2={yMinW} stroke={accentColor} strokeWidth={1.5} />
              <rect
                x={cx - boxW / 2}
                y={top}
                width={boxW}
                height={Math.max(2, bottom - top)}
                fill={`${accentColor}33`}
                stroke={accentColor}
                strokeWidth={1.5}
              />
              <line
                x1={cx - boxW / 2 - 2}
                x2={cx + boxW / 2 + 2}
                y1={yMed}
                y2={yMed}
                stroke={accentColor}
                strokeWidth={2.5}
              />
            </g>
          )
        })}
        {boxes.map((b, i) => {
          const cx = padL + (i + 0.5) * cellW
          return (
            <text key={`lab-${i}`} x={cx} y={h - 8} textAnchor="middle" fill="#7a94c8" fontSize={12}>
              {b.label}
            </text>
          )
        })}
        <line x1={padL} x2={padL} y1={padT} y2={padT + innerH} stroke="#2e4a94" />
        <line
          x1={padL}
          x2={padL + innerW}
          y1={padT + innerH}
          y2={padT + innerH}
          stroke="#2e4a94"
        />
        {[0, 0.5, 1].map((t) => {
          const v = yMin + t * span
          const y = toY(v)
          return (
            <g key={t}>
              <line x1={padL - 4} x2={padL} y1={y} y2={y} stroke="#2e4a94" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#5c7299" fontSize={10}>
                {v.toFixed(1)}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
