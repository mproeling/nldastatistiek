import type { Module, RichFlashcard, VisualData } from '../types'
import { get_module_visuals } from './moduleVisual'

const ICONS = new Set(['BarChart2', 'Dices', 'TrendingUp', 'FlaskConical'])

/** Diepe kopie; breekt gedeelde refs en alleen JSON-sequenceerbare data. */
export function safe_json_clone<T> (x: T): T {
  return JSON.parse(JSON.stringify(x)) as T
}

/**
 * Zelfde inhouddelen als `default_module_payload` in api/src/routes/content.js
 * (gebruikt voor opslaan en een stabiele dirty-check t.o.v. de serverrespons).
 */
export function module_to_api_shape (m: Partial<Module> | null | undefined): Record<string, unknown> {
  const b = m || ({} as Partial<Module>)
  const vlist = get_module_visuals(b as Module)
  const visuals: VisualData[] | undefined = vlist.length > 0 ? safe_json_clone(vlist) : undefined
  const firstVisual =
    visuals && visuals.length > 0 ? visuals[0] : undefined
  return {
    title: String(b.title || 'Nieuwe module').trim() || 'Nieuwe module',
    subtitle: String(b.subtitle || '').trim(),
    description: String(b.description || '').trim(),
    icon: ICONS.has(b.icon as string) ? b.icon : 'BarChart2',
    colorClass: String(b.colorClass || 'text-gold border-gold/30 bg-gold/10'),
    accentColor: String(b.accentColor || '#d4af37'),
    difficulty: ['beginner', 'intermediate', 'advanced'].includes(b.difficulty as string) ? b.difficulty : 'beginner',
    topics: Array.isArray(b.topics) ? b.topics : [],
    flashcards: Array.isArray(b.flashcards)
      ? (b.flashcards as RichFlashcard[]).map((fc) => ({
          front: String(fc?.front || ''),
          back: String(fc?.back || ''),
        }))
      : [],
    visual: firstVisual,
    visuals,
    summary: b.summary != null ? String(b.summary) : '',
    estimatedTime: Math.max(5, Math.min(600, Number(b.estimatedTime) || 30)),
  }
}
