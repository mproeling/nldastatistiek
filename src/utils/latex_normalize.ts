/**
 * Zet gangbare LaTeX-inline/display-notatie om naar $...$ / $$...$$ zodat
 * remark-math + rehype-katex ze herkennen. Veel modellen gebruiken \( \) en \[ \].
 */
export function normalize_latex_for_remark_math(src: string): string {
  let s = src

  // Display: \[ ... \]  (eerst, om geneste \( te ontzien)
  s = s.replace(/\\\[([\s\S]*?)\\\]/g, (_, body: string) => {
    const t = body.trim()
    return t ? `\n\n$$\n${t}\n$$\n\n` : ''
  })

  // Inline: \( ... \)
  s = s.replace(/\\\(([\s\S]*?)\\\)/g, (_, body: string) => {
    const t = body.trim()
    return t ? `$${t}$` : ''
  })

  // "(x_{\text{mod}})" zonder \( — veel modellen zetten alleen ronde haakjes om LaTeX
  s = s.replace(
    /\(([a-zA-Z])_\{\\text\{([^}]+)\}\}\)/g,
    (_, letter: string, inner: string) => `$${letter}_{\\text{${inner}}}$`
  )

  return s
}
