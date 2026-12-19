/**
 * Koninklijke Landmacht: volgorde laag → hoog zoals de tabellen onder **Rangen** op Wikipedia
 * (eerst OR-1 … OR-9/OR-8, daarna OF-D … OF-9; OF-10 veldmaarschalk weggelaten — afgeschaft).
 * Zelfde bestanden als op die pagina (Commons).
 *
 * @see https://nl.wikipedia.org/wiki/Koninklijke_Landmacht#Rangen
 * @see https://commons.wikimedia.org/wiki/Category:Military_rank_insignia_of_the_Army_of_the_Netherlands
 */

export type NlLandmachtRankRow = {
  game_level: number
  /** Bestandsnaam op Commons (incl. extensie). */
  commons_filename: string
  /** Weergavenaam; aanspreektitel bij de landmacht (wapens zoals huzaar niet vermeld). */
  name_progression: string
}

const CORE: readonly Omit<NlLandmachtRankRow, 'game_level'>[] = [
  { commons_filename: 'Nl-landmacht-soldaat-der-3e-klasse.svg', name_progression: 'Soldaat der 3e klasse' },
  { commons_filename: 'Nl-landmacht-soldaat_der_2e_klasse.svg', name_progression: 'Soldaat der 2e klasse' },
  { commons_filename: 'Nl-landmacht-soldaat_der_1e_klasse.svg', name_progression: 'Soldaat der 1e klasse' },
  { commons_filename: 'Nl-landmacht-korporaal.svg', name_progression: 'Korporaal' },
  { commons_filename: 'Nl-landmacht-korporaal_der_1e_klasse.svg', name_progression: 'Korporaal der 1e klasse' },
  { commons_filename: 'Nl-landmacht-sergeant-wachtmeester.svg', name_progression: 'Sergeant' },
  {
    commons_filename: 'Nl-landmacht-sergeant_der_1e_klasse-wachtmeester-der-1e-klasse.svg',
    name_progression: 'Sergeant der 1e klasse',
  },
  {
    commons_filename: 'Nl-landmacht-sergeant_majoor-opperwachtmeester.svg',
    name_progression: 'Sergeant-majoor',
  },
  { commons_filename: 'Nl-landmacht-adjudant_onderofficier.svg', name_progression: 'Adjudant-onderofficier' },
  { commons_filename: 'Nl-landmacht-vaandrig.svg', name_progression: 'Vaandrig' },
  { commons_filename: 'Nl-landmacht-tweede_luitenant.svg', name_progression: 'Tweede luitenant' },
  { commons_filename: 'Nl-landmacht-eerste_luitenant.svg', name_progression: 'Eerste luitenant' },
  { commons_filename: 'Nl-landmacht-kapitein_ritmeester.svg', name_progression: 'Kapitein' },
  { commons_filename: 'Nl-landmacht-majoor.svg', name_progression: 'Majoor' },
  { commons_filename: 'Nl-landmacht-luitenant_kolonel.svg', name_progression: 'Luitenant-kolonel' },
  { commons_filename: 'Nl-landmacht-kolonel.svg', name_progression: 'Kolonel' },
  { commons_filename: 'Nl-landmacht-brigade_generaal.svg', name_progression: 'Brigadegeneraal' },
  { commons_filename: 'Nl-landmacht-generaal_majoor.svg', name_progression: 'Generaal-majoor' },
  { commons_filename: 'Nl-landmacht-luitenant_generaal.svg', name_progression: 'Luitenant-generaal' },
  { commons_filename: 'Nl-landmacht-generaal.svg', name_progression: 'Generaal' },
]

export const NL_LANDMACHT_RANK_STEPS: readonly NlLandmachtRankRow[] = CORE.map((row, i) => ({
  game_level: i + 1,
  ...row,
}))

export const NL_LANDMACHT_RANK_COUNT = NL_LANDMACHT_RANK_STEPS.length

/** Redirect naar het SVG op upload.wikimedia.org; `filename` = Commons-bestandsnaam. */
export function nl_kl_commons_file_url(filename: string): string {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(filename)}`
}

export function nl_landmacht_rank_for_game_level(level: number): NlLandmachtRankRow | undefined {
  const L = Math.floor(Number(level))
  if (!Number.isFinite(L) || L < 1 || L > NL_LANDMACHT_RANK_COUNT) return undefined
  return NL_LANDMACHT_RANK_STEPS[L - 1]
}
