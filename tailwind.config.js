/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#e8edf5',
          100: '#c5d0e8',
          200: '#9fb2d8',
          300: '#7a94c8',
          400: '#5f7dbe',
          500: '#3d5aa8',
          600: '#2e4a94',
          700: '#1e3470',
          800: '#172a56',
          900: '#0d1b2a',
          950: '#070f18',
        },
        gold: {
          light: '#f0d060',
          DEFAULT: '#d4af37',
          dark: '#b8941e',
        },
      },
      keyframes: {
        claimBurst: {
          '0%': { transform: 'scale(1)', filter: 'brightness(1)' },
          '35%': {
            transform: 'scale(1.14)',
            filter: 'brightness(1.35) drop-shadow(0 0 14px rgba(250, 204, 21, 0.55))',
          },
          '100%': { transform: 'scale(1)', filter: 'brightness(1)' },
        },
        xpClaimShine: {
          '0%': { transform: 'translateX(-100%) skewX(-12deg)' },
          '100%': { transform: 'translateX(260%) skewX(-12deg)' },
        },
        xpClaimGlow: {
          '0%, 100%': {
            boxShadow:
              '0 0 0 1px rgba(253, 230, 138, 0.35), 0 4px 24px -6px rgba(251, 191, 36, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.55)',
          },
          '50%': {
            boxShadow:
              '0 0 0 1px rgba(254, 249, 195, 0.5), 0 8px 32px -8px rgba(251, 191, 36, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.65)',
          },
        },
      },
      animation: {
        'claim-burst': 'claimBurst 0.52s ease-out',
        'xp-claim-shine': 'xpClaimShine 4s ease-in-out infinite',
        'xp-claim-glow': 'xpClaimGlow 3s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
