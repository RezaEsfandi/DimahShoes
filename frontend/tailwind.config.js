/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        oxblood: { DEFAULT: '#7a1f2e', deep: '#5e1522' },
        anar: '#a3233a',
        gum: '#d9a24a',
        bottle: '#2f5d4a',
        navy: '#23344f',
        ink: { DEFAULT: '#2a171c', soft: '#5d4a4f' },
        page: '#f7f9f9',
        line: 'rgb(42 23 28 / 0.16)',
        box: { blue: '#c5d8e3', rose: '#e6c9cb', gum: '#ecd3a2', moss: '#c3d3c6' },
      },
      fontFamily: {
        sans: ['"Vazirmatn Variable"', 'Tahoma', 'sans-serif'],
        sign: ['Lalezar', '"Vazirmatn Variable"', 'Tahoma', 'sans-serif'],
      },
      borderRadius: { DEFAULT: '4px', box: '6px' },
      maxWidth: { shop: '1320px' },
    },
  },
}
