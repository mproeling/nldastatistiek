/**
 * Zelfde drempels als `api/src/xp.js` — wijzig daar en hier tegelijk.
 */
export const XP_MAX_LEVEL = 20

export const XP_MIN_FOR_LEVEL: Readonly<Record<number, number>> = {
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

/**
 * XP binnen het huidige niveau t.o.v. het volgende (cumulatief `xp_total`).
 * `null` op max. niveau.
 */
export function xp_band_toward_next(level: number, xp_total: number): { gained: number; need: number } | null {
  const L = Math.max(1, Math.min(XP_MAX_LEVEL, Math.floor(Number(level)) || 1))
  if (L >= XP_MAX_LEVEL) return null
  const floor = XP_MIN_FOR_LEVEL[L] ?? 0
  const ceiling = XP_MIN_FOR_LEVEL[L + 1]
  if (ceiling === undefined) return null
  const need = ceiling - floor
  const gained = Math.max(0, Math.floor(Number(xp_total)) || 0) - floor
  return { gained: Math.min(Math.max(0, gained), need), need }
}

export type XpLevelRow = {
  level: number
  min_total_xp: number
  xp_for_next: number | null
}

/** Zelfde logica als `api/src/xp.js` `build_xp_level_table`. */
export function build_xp_level_table(): XpLevelRow[] {
  const rows: XpLevelRow[] = []
  for (let L = 1; L <= XP_MAX_LEVEL; L++) {
    const min_total = XP_MIN_FOR_LEVEL[L] ?? 0
    const next_min = L < XP_MAX_LEVEL ? XP_MIN_FOR_LEVEL[L + 1] : undefined
    rows.push({
      level: L,
      min_total_xp: min_total,
      xp_for_next: next_min !== undefined ? next_min - min_total : null,
    })
  }
  return rows
}
