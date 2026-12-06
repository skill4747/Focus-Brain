import forms from '@tailwindcss/forms';

/** Focus Brain design tokens. Light theme only. */
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    container: { center: true, padding: { DEFAULT: '1.25rem', lg: '2rem' }, screens: { '2xl': '1240px' } },
    extend: {
      colors: {
        brand: {
          50: '#EFF5FF', 100: '#DCE8FD', 200: '#BFD5FB', 300: '#93B8F6', 400: '#6094EE',
          500: '#3B73E0', 600: '#2558C7', 700: '#1E46A3', 800: '#1C3C84', 900: '#1B3469', 950: '#122244',
        },
        teal: {
          50: '#EEFAF8', 100: '#D4F2EE', 200: '#A9E5DD', 300: '#74D0C6', 400: '#41B5AA',
          500: '#24998F', 600: '#187B74', 700: '#16635E', 800: '#154F4C', 900: '#14423F',
        },
        ice: { 50: '#F7FAFD', 100: '#EFF4FA', 200: '#E3ECF6', 300: '#D2DFEE' },
        ink: { DEFAULT: '#0F1B2D', soft: '#33415C', muted: '#5B6B84', faint: '#8A97AB' },
        /** Warm atlas paper behind anatomical plates (images are multiplied onto it). */
        paper: { DEFAULT: '#FAF7F0', deep: '#F3EEE2', edge: '#E7DFCC' },
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Source Serif 4 Variable"', '"Source Serif 4"', 'Georgia', 'serif'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],
      },
      borderRadius: { xl: '0.875rem', '2xl': '1.125rem', '3xl': '1.5rem' },
      boxShadow: {
        xs: '0 1px 2px 0 rgba(15, 27, 45, 0.04)',
        card: '0 1px 2px rgba(15, 27, 45, 0.04), 0 4px 16px -4px rgba(15, 27, 45, 0.06)',
        raised: '0 2px 4px rgba(15, 27, 45, 0.04), 0 12px 32px -8px rgba(15, 27, 45, 0.12)',
        focus: '0 0 0 3px rgba(37, 88, 199, 0.18)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-up': { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
      },
      animation: {
        'fade-in': 'fade-in 160ms ease-out',
        'slide-up': 'slide-up 200ms ease-out',
      },
    },
  },
  plugins: [forms({ strategy: 'class' })],
};
