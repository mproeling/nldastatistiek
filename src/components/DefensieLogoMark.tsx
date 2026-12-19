import { type HTMLAttributes } from 'react'

/**
 * Alleen linkerpaneel wapen (viewBox ~0–44px; totaal 186px breed met woordmerk).
 * Zonder “Ministerie van Defensie”-tekst in de SVG ernaast, staat “DSCE” wél dicht bij het blauwe schild.
 *
 * Bestand: `public/defensie-logo.svg` (Wikimedia / ministerie).
 */
const inner_img =
  'h-full w-[calc(100%*186.49/44)] max-w-none object-left object-top block'

const shells = {
  /** Navbar */
  sm: 'h-7 w-[calc(1.75rem*44/77)] sm:h-8 sm:w-[calc(2rem*44/77)]',
  /** Login mobiel, compact */
  md: 'h-8 w-[calc(2rem*44/77)]',
  /** Login desktop, onboarding */
  lg: 'h-9 w-[calc(2.25rem*44/77)] sm:h-10 sm:w-[calc(2.5rem*44/77)]',
} as const

type Size = keyof typeof shells

type Props = {
  size?: Size
  className?: string
} & HTMLAttributes<HTMLDivElement>

export function DefensieLogoMark({ size = 'sm', className, ...div_rest }: Props): JSX.Element {
  return (
    <div
      className={`shrink-0 overflow-hidden ${shells[size]}${className ? ` ${className}` : ''}`}
      {...div_rest}
    >
      <img
        src="/defensie-logo.svg"
        alt="Ministerie van Defensie"
        className={inner_img}
        decoding="async"
        draggable={false}
      />
    </div>
  )
}
