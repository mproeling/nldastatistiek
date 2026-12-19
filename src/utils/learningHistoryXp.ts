/**
 * Zelfde regels als `api/src/xp.js` → `xp_for_learning_history_entry`.
 * Alleen voor UI; bij wijzigingen daar ook dit bestand aanpassen.
 */

/** Zelfde sleutel als `api/src/routes/learning_history.js` (pending tot de student claimt). */
export const DSCE_LH_XP_PENDING_KEY = '_dsce_xp_pending_claim'

export const DSCE_LH_XP_CLAIMED_KEY = '_dsce_xp_claimed'
export const DSCE_LH_XP_CLAIMED_AT_KEY = '_dsce_xp_claimed_at'

const LEARNING_HISTORY_XP_LOW = 25
const LEARNING_HISTORY_XP_MID = 100
const LEARNING_HISTORY_XP_HIGH = 500

const DIFFICULTY_LOW = new Set([
  'laag',
  'low',
  'beginner',
  'easy',
  'gemakkelijk',
  'basis',
])
const DIFFICULTY_MID = new Set(['middel', 'medium', 'intermediate', 'midden', 'matig'])
const DIFFICULTY_HIGH = new Set(['hoog', 'high', 'advanced', 'moeilijk', 'gevorderd'])

const LEARNING_BODY_KEYS = [
  'samenvatting',
  'Samenvatting',
  'summary',
  'Summary',
  'text',
  'Text',
  'content',
  'Content',
  'onderwerp',
  'Onderwerp',
  'label',
  'Label',
  'title',
  'Title',
] as const

function difficulty_tier_from_string(raw: unknown): 'low' | 'mid' | 'high' | null {
  if (raw == null || typeof raw !== 'string') return null
  let s = raw.trim().toLowerCase()
  s = s.replace(/^["'`]+|["'`]+$/g, '')
  s = s.replace(/\.+$/g, '')
  if (!s) return null
  if (DIFFICULTY_LOW.has(s)) return 'low'
  if (DIFFICULTY_MID.has(s)) return 'mid'
  if (DIFFICULTY_HIGH.has(s)) return 'high'
  return null
}

function difficulty_tier_from_numeric(raw: unknown): 'low' | 'mid' | 'high' | null {
  const x = Math.floor(Number(raw))
  if (x === 1) return 'low'
  if (x === 2) return 'mid'
  if (x === 3) return 'high'
  return null
}

function learning_object_has_body(o: Record<string, unknown>): boolean {
  const check = (x: unknown) => {
    if (!x || typeof x !== 'object' || Array.isArray(x)) return false
    const rec = x as Record<string, unknown>
    for (const k of LEARNING_BODY_KEYS) {
      const v = rec[k]
      if (typeof v === 'string' && v.trim().length >= 2) return true
    }
    return false
  }
  return check(o) || check(o.data)
}

function collect_candidate_fields(o: Record<string, unknown>, out: unknown[]): void {
  const keys = [
    'niveau',
    'Niveau',
    'difficulty',
    'Difficulty',
    'moeilijkheid',
    'Moeilijkheid',
    'complexiteit',
    'moeilijkheidsgraad',
    'difficultyLevel',
    'difficulty_level',
  ] as const
  for (const k of keys) {
    if (o[k] !== undefined && o[k] !== null) out.push(o[k])
  }
}

function tier_from_object(o: Record<string, unknown>): 'low' | 'mid' | 'high' | null {
  const candidates: unknown[] = []
  collect_candidate_fields(o, candidates)
  if (o.data !== undefined && typeof o.data === 'object' && o.data !== null && !Array.isArray(o.data)) {
    collect_candidate_fields(o.data as Record<string, unknown>, candidates)
  }
  for (const c of candidates) {
    if (typeof c === 'number' && Number.isFinite(c)) {
      const t = difficulty_tier_from_numeric(c)
      if (t) return t
    }
    const t = difficulty_tier_from_string(typeof c === 'string' ? c : c != null ? String(c) : '')
    if (t) return t
    const n = difficulty_tier_from_numeric(c)
    if (n) return n
  }
  return null
}

export function xp_for_learning_history_entry(entry: unknown): number {
  if (entry === null || entry === undefined) return 0

  if (typeof entry === 'string') {
    const t = entry.trim()
    if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
      try {
        const parsed = JSON.parse(t) as unknown
        if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
          return xp_for_learning_history_entry(parsed)
        }
      } catch {
        /* platte tekst */
      }
    }
    const from_kw = difficulty_tier_from_string(entry)
    if (from_kw) {
      if (from_kw === 'low') return LEARNING_HISTORY_XP_LOW
      if (from_kw === 'mid') return LEARNING_HISTORY_XP_MID
      return LEARNING_HISTORY_XP_HIGH
    }
    if (entry.trim().length >= 24) return LEARNING_HISTORY_XP_LOW
    return 0
  }

  if (typeof entry === 'object' && !Array.isArray(entry)) {
    const root = entry as Record<string, unknown>
    if (typeof root.entry === 'string') {
      const from_wrapped_string = xp_for_learning_history_entry(root.entry)
      if (from_wrapped_string > 0) return from_wrapped_string
    }
    const inner =
      root.entry !== undefined && typeof root.entry === 'object' && root.entry !== null && !Array.isArray(root.entry)
        ? (root.entry as Record<string, unknown>)
        : root
    let tier = tier_from_object(inner)
    if (!tier && learning_object_has_body(inner)) tier = 'mid'
    if (!tier) return 0
    if (tier === 'low') return LEARNING_HISTORY_XP_LOW
    if (tier === 'mid') return LEARNING_HISTORY_XP_MID
    return LEARNING_HISTORY_XP_HIGH
  }

  return 0
}

/** Openstaande XP op één historie-item (claim-knop); 0 als er niets te claimen valt. */
export function xp_pending_for_learning_history_entry (entry: unknown): number {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return 0
  const v = (entry as Record<string, unknown>)[DSCE_LH_XP_PENDING_KEY]
  const n = Math.floor(Number(v))
  return n > 0 ? n : 0
}

/** Leerpunt-XP staat als geclaimd vast in `learning_history` (na succesvol claim-endpoint). */
export function learning_history_entry_is_claimed (entry: unknown): boolean {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false
  return (entry as Record<string, unknown>)[DSCE_LH_XP_CLAIMED_KEY] === true
}

export function learning_history_entry_claimed_at (entry: unknown): string | null {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null
  const v = (entry as Record<string, unknown>)[DSCE_LH_XP_CLAIMED_AT_KEY]
  return typeof v === 'string' && v.trim().length > 0 ? v : null
}

/** Bedrag op de Claim-knop; 0 wanneer al geclaimed of geen tier-XP (sync met `/claim-xp`). */
export function xp_claim_amount_for_learning_history_entry (entry: unknown): number {
  if (learning_history_entry_is_claimed(entry)) return 0
  const p = xp_pending_for_learning_history_entry(entry)
  if (p > 0) return p
  return xp_for_learning_history_entry(entry)
}
