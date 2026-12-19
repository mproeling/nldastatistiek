/** Gedeelde weergave voor meldingen (bel + geschiedenis). */

export function format_notification_time(iso: string): string {
  try {
    return new Intl.DateTimeFormat('nl-NL', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function notification_link_for_kind (kind: string): string {
  if (kind === 'learning_history_unclaimed') return '/progressie#leergeschiedenis-heading'
  return '/progressie'
}

export function generic_notification_label(kind: string): string {
  if (kind === 'learning_history_unclaimed') {
    return 'Je hebt nog leerpunt-XP om te claimen.'
  }
  if (kind === 'level_up') return 'Je voortgang is bijgewerkt.'
  return 'Er is iets nieuws voor je.'
}
