// The shop's own colours arrive as variables from src/lib/theme.ts, so staff can change them in the panel.
const own = (name) => `rgb(var(--c-${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        oxblood: { DEFAULT: own('primary'), deep: own('primary-deep') },
        anar: own('sale'),
        brass: own('accent'),
        bottle: '#24503f',
        navy: '#1f2d40',
        ink: { DEFAULT: own('dark'), soft: own('dark-soft') },
        page: '#ffffff',
        well: '#edefee',
        line: 'rgb(var(--c-dark) / 0.16)',
      },
      fontFamily: {
        sans: ['var(--font-body)', '"Vazirmatn Variable"', 'Tahoma', 'sans-serif'],
        sign: ['var(--font-heading)', '"Vazirmatn Variable"', 'Tahoma', 'sans-serif'],
      },
      borderRadius: { DEFAULT: '2px', box: '2px' },
      maxWidth: { shop: '1320px' },
    },
  },
}
