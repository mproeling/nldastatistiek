/**
 * XP en levels: cumulatieve totaal-XP als gehele getallen.
 * Module-XP: zie progress-route — alleen de stijging in score (0–100) wordt 1-op-1 als XP bijgeschreven.
 *
 * Aantal levels = rangen Koninklijke Landmacht in `src/data/nl_landmacht_ranks.ts` (1 embleem per niveau).
 */

const MAX_LEVEL = 20

/** Minimale xp_total om level L te hebben (L = 1 … MAX_LEVEL). */
const XP_MIN_FOR_LEVEL = {
  1: 0,
  2: 50,
  3: 130,
  4: 250,
  5: 400,
  6: 600,
  7: 850,
  8: 1150,
  9: 1500,
  10: 1950,
  11: 2500,
  12: 3200,
  13: 4100,
  14: 5300,
  15: 6200,
  16: 7200,
  17: 8400,
  18: 9800,
  19: 11400,
  20: 13300,
}

function level_from_xp(xp) {
  const x = Math.max(0, Math.floor(Number(xp) || 0))
  let L = 1
  for (let k = 2; k <= MAX_LEVEL; k++) {
    if (x >= XP_MIN_FOR_LEVEL[k]) L = k
  }
  return L
}

/** Rijen voor UI: per niveau minimale totaal-XP en stap omhoog (laatste niveau: null). */
function build_xp_level_table() {
  const rows = []
  for (let L = 1; L <= MAX_LEVEL; L++) {
    const min_total = XP_MIN_FOR_LEVEL[L]
    const next_min = L < MAX_LEVEL ? XP_MIN_FOR_LEVEL[L + 1] : null
    rows.push({
      level: L,
      min_total_xp: min_total,
      xp_for_next: next_min !== null ? next_min - min_total : null,
    })
  }
  return rows
}

/** XP bij een nieuw leerpunt (learning_history append), alleen als moeilijkheid herkenbaar is. */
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
const DIFFICULTY_MID = new Set([
  'middel',
  'medium',
  'intermediate',
  'midden',
  'matig',
])
const DIFFICULTY_HIGH = new Set(['hoog', 'high', 'advanced', 'moeilijk', 'gevorderd'])

function difficulty_tier_from_string(raw) {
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

function difficulty_tier_from_numeric(raw) {
  const x = Math.floor(Number(raw))
  if (x === 1) return 'low'
  if (x === 2) return 'mid'
  if (x === 3) return 'high'
  return null
}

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
]

function learning_object_has_body(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return false
  const check = (x) => {
    if (!x || typeof x !== 'object' || Array.isArray(x)) return false
    for (const k of LEARNING_BODY_KEYS) {
      const v = x[k]
      if (typeof v === 'string' && v.trim().length >= 2) return true
    }
    return false
  }
  return check(o) || check(o.data)
}

function collect_candidate_fields(o, out) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return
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
  ]
  for (const k of keys) {
    if (o[k] !== undefined && o[k] !== null) out.push(o[k])
  }
}

function tier_from_object(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null
  const candidates = []
  collect_candidate_fields(o, candidates)
  if (o.data !== undefined && typeof o.data === 'object' && !Array.isArray(o.data)) {
    collect_candidate_fields(o.data, candidates)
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

/**
 * Bepaalt XP voor één toegevoegd leerpunt.
 * - Expliciete moeilijkheid via tekst of 1/2/3 → 25 / 100 / 500
 * - Object met leestekst (`samenvatting`/`summary`/…) maar zonder moeilijkheid → **middel (100)** (n8n-standaard)
 * - Losse tekst zonder trefwoord → **laag (25)** vanaf ~24 tekens (samenvatting als platte string)
 */
function xp_for_learning_history_entry(entry) {
  if (entry === null || entry === undefined) return 0

  if (typeof entry === 'string') {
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
    const inner =
      entry.entry !== undefined && typeof entry.entry === 'object' && !Array.isArray(entry.entry)
        ? entry.entry
        : entry
    let tier = tier_from_object(inner)
    if (!tier && learning_object_has_body(inner)) tier = 'mid'
    if (!tier) return 0
    if (tier === 'low') return LEARNING_HISTORY_XP_LOW
    if (tier === 'mid') return LEARNING_HISTORY_XP_MID
    return LEARNING_HISTORY_XP_HIGH
  }

  return 0
}

module.exports = {
  MAX_LEVEL,
  XP_MIN_FOR_LEVEL,
  level_from_xp,
  build_xp_level_table,
  xp_for_learning_history_entry,
  LEARNING_HISTORY_XP_LOW,
  LEARNING_HISTORY_XP_MID,
  LEARNING_HISTORY_XP_HIGH,
}
