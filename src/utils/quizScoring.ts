import type { Question } from '../types'

/** Eén verwacht open antwoord: exact (na normalisatie), of deelstring / breuk / getal volgens eenvoudige regels. */
export function open_answer_matches (expected: string, given: string): boolean {
  const e0 = expected.trim()
  const g0 = given.trim()
  if (!e0 || !g0) return false

  const g_norm = g0.toLowerCase().replace(/\s+/g, ' ')
  const e_norm = e0.toLowerCase().replace(/\s+/g, ' ')
  if (g_norm === e_norm) return true

  const gC = g0.toLowerCase().replace(/\s/g, '')
  const eC = e0.toLowerCase().replace(/\s/g, '')

  if (/^\d+\/\d+$/.test(eC)) return gC.includes(eC)

  if (/^-?\d+[\.,]\d+$/.test(eC)) {
    const dot = eC.replace(',', '.')
    return gC.includes(dot) || gC.includes(eC)
  }

  if (/^\d+%$/.test(eC)) return gC.includes(eC) || g_norm.includes(e_norm)

  if (/^\d+$/.test(eC)) return new RegExp(`(^|\\D)${eC}(\\D|$)`).test(g_norm)

  if (e_norm.length >= 5) return g_norm.includes(e_norm)

  return g_norm.includes(e_norm)
}

export function is_open_question_correct (q: Question, answer: string): boolean {
  const expected = (q.correctAnswer || '').trim()
  if (!expected) return false
  return open_answer_matches(expected, answer)
}

export function is_question_correct (q: Question, user_answer: string | undefined): boolean {
  if (q.type === 'mcq') return (user_answer || '') === String(q.correct)
  return is_open_question_correct(q, user_answer || '')
}
