import type {
  BarVisual,
  BoxplotRow,
  BoxplotVisual,
  LineVisual,
  Module,
  PieVisual,
  ScatterPoint,
  ScatterVisual,
  VisualData,
  VisualKind,
} from '../types'

/** Alle grafieken van een module (meerdere of legacy `visual`). */
export function get_module_visuals (m: Pick<Module, 'visual' | 'visuals'> | null | undefined): VisualData[] {
  if (!m) return []
  if (m.visuals && m.visuals.length) {
    return m.visuals
      .map((v) => normalize_visual(v) ?? (v as VisualData))
      .filter((v): v is VisualData => v != null && typeof v === 'object')
  }
  if (m.visual) {
    const n = normalize_visual(m.visual)
    return n ? [n] : []
  }
  return []
}

export function empty_visual(kind: VisualKind = 'bar'): VisualData {
  const base = { title: '', description: '', insights: [''] as string[] }
  if (kind === 'bar') {
    return {
      ...base,
      kind: 'bar',
      chartData: [{ label: '', count: 0 }],
    }
  }
  if (kind === 'line') {
    return {
      ...base,
      kind: 'line',
      chartData: [{ label: '', count: 0 }],
    } as LineVisual
  }
  if (kind === 'pie') {
    return {
      ...base,
      kind: 'pie',
      chartData: [{ label: '', count: 0 }],
    } as PieVisual
  }
  if (kind === 'scatter') {
    return {
      ...base,
      kind: 'scatter',
      points: [{ x: 0, y: 0, label: '' }],
      xAxisLabel: '',
      yAxisLabel: '',
    }
  }
  const empty_box: BoxplotRow = { label: '', min: 0, q1: 1, median: 2, q3: 3, max: 4 }
  return { ...base, kind: 'boxplot', boxes: [empty_box], yAxisLabel: '' }
}

/**
 * Oude modules zonder `kind` worden als staafdiagram gelezen; ontbrekende velden vullen we aan.
 */
export function normalize_visual(raw: unknown): VisualData | undefined {
  if (raw == null || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  const title = String(o.title ?? '')
  const description = String(o.description ?? '')
  const insights = Array.isArray(o.insights)
    ? (o.insights as unknown[]).map((x) => String(x))
    : ['']
  if (o.kind === 'boxplot' && Array.isArray(o.boxes)) {
    const boxes = (o.boxes as unknown[])
      .map((row) => {
        if (row == null || typeof row !== 'object') return null
        const b = row as Record<string, unknown>
        return {
          label: String(b.label ?? ''),
          min: Number(b.min) || 0,
          q1: Number(b.q1) || 0,
          median: Number(b.median) || 0,
          q3: Number(b.q3) || 0,
          max: Number(b.max) || 0,
        } as BoxplotRow
      })
      .filter((x): x is BoxplotRow => x != null)
    if (boxes.length === 0) return undefined
    return { kind: 'boxplot', title, description, insights, boxes, yAxisLabel: String(o.yAxisLabel ?? '') }
  }
  if (o.kind === 'scatter' && Array.isArray(o.points)) {
    const points = (o.points as unknown[])
      .map((row) => {
        if (row == null || typeof row !== 'object') return null
        const p = row as Record<string, unknown>
        return {
          x: Number(p.x) || 0,
          y: Number(p.y) || 0,
          label: p.label != null ? String(p.label) : undefined,
        } as ScatterPoint
      })
      .filter((x): x is ScatterPoint => x != null)
    if (points.length === 0) return { kind: 'scatter', title, description, insights, points: [{ x: 0, y: 0 }], xAxisLabel: String(o.xAxisLabel ?? ''), yAxisLabel: String(o.yAxisLabel ?? '') }
    return { kind: 'scatter', title, description, insights, points, xAxisLabel: String(o.xAxisLabel ?? ''), yAxisLabel: String(o.yAxisLabel ?? '') }
  }
  if (Array.isArray(o.chartData)) {
    const chartData = (o.chartData as unknown[]).map((row) => {
      if (row == null || typeof row !== 'object') return { label: '', count: 0 }
      const c = row as Record<string, unknown>
      return { label: String(c.label ?? ''), count: Number(c.count) || 0 }
    })
    const k = o.kind
    if (k === 'line') {
      return { kind: 'line', title, description, insights, chartData }
    }
    if (k === 'pie') {
      return { kind: 'pie', title, description, insights, chartData }
    }
    let referenceLines: BarVisual['referenceLines'] | undefined
    if (Array.isArray(o.referenceLines)) {
      referenceLines = (o.referenceLines as unknown[]).map((r) => {
        if (r == null || typeof r !== 'object') return { atLabel: '', color: '#94a3b8' }
        const b = r as Record<string, unknown>
        return { atLabel: String(b.atLabel ?? ''), color: String(b.color ?? '#94a3b8'), label: b.label != null ? String(b.label) : undefined }
      })
    }
    return { kind: 'bar', title, description, insights, chartData, referenceLines }
  }
  return undefined
}
