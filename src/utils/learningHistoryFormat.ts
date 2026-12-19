import {
  DSCE_LH_XP_CLAIMED_AT_KEY,
  DSCE_LH_XP_CLAIMED_KEY,
  DSCE_LH_XP_PENDING_KEY,
} from './learningHistoryXp'

const BAD_OBJECT_PLACEHOLDER = '[object Object]'

function learning_entry_with_meta (main: string, o: Record<string, unknown>): string {
  const onderwerp = typeof o.onderwerp === 'string' ? o.onderwerp.trim() : ''
  const niveau = typeof o.niveau === 'string' ? o.niveau.trim() : ''
  const parts: string[] = []
  if (onderwerp) parts.push(`Onderwerp: ${onderwerp}`)
  parts.push(main)
  if (niveau) parts.push(`Niveau: ${niveau}`)
  return parts.join(' — ')
}

/** Leesbare weergave voor één element uit `learning_history` (JSONB-array). */
export function format_learning_entry (entry: unknown, depth = 0): string {
  if (depth > 10) return '…'
  if (entry === null || entry === undefined) return ''

  if (typeof entry === 'string') {
    const t = entry.trim()
    if (t === BAD_OBJECT_PLACEHOLDER || t === '') {
      return 'Leesbare tekst ontbreekt (vaak door een opslagfout). Verwijder dit item of voeg opnieuw toe via Aton.'
    }
    if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
      try {
        return format_learning_entry(JSON.parse(t), depth + 1)
      } catch {
        /* niet-JSON string */
      }
    }
    return entry
  }

  if (Array.isArray(entry)) {
    if (entry.length === 0) return ''
    if (entry.length === 1) return format_learning_entry(entry[0], depth + 1)
    return entry.map((e) => format_learning_entry(e, depth + 1)).filter(Boolean).join('\n\n')
  }

  if (typeof entry === 'object') {
    const o = { ...(entry as Record<string, unknown>) }
    delete o[DSCE_LH_XP_PENDING_KEY]
    delete o[DSCE_LH_XP_CLAIMED_KEY]
    delete o[DSCE_LH_XP_CLAIMED_AT_KEY]

    if (o.entry !== undefined && o.entry !== null) {
      return format_learning_entry(o.entry, depth + 1)
    }

    const text_keys = ['samenvatting', 'summary', 'text', 'content', 'label', 'title'] as const
    for (const key of text_keys) {
      const v = o[key]
      if (typeof v === 'string' && v.trim()) {
        return learning_entry_with_meta(v.trim(), o)
      }
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const inner = format_learning_entry(v, depth + 1)
        if (inner && inner !== BAD_OBJECT_PLACEHOLDER) {
          return learning_entry_with_meta(inner, o)
        }
      }
    }

    try {
      return JSON.stringify(o, null, 2)
    } catch {
      return BAD_OBJECT_PLACEHOLDER
    }
  }

  return String(entry)
}
