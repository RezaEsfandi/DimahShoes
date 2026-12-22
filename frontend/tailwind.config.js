/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        oxblood: { DEFAULT: '#5e1a27', deep: '#430f1a' },
        anar: '#a01f36',
        brass: '#c8ad7c',
        bottle: '#24503f',
        navy: '#1f2d40',
        ink: { DEFAULT: '#211a1c', soft: '#5f5659' },
        page: '#ffffff',
        well: '#edefee',
        line: 'rgb(33 26 28 / 0.16)',
      },
      fontFamily: {
        sans: ['"Vazirmatn Variable"', 'Tahoma', 'sans-serif'],
        sign: ['"Markazi Text Variable"', '"Vazirmatn Variable"', 'Tahoma', 'sans-serif'],
      },
      borderRadius: { DEFAULT: '2px', box: '2px' },
      maxWidth: { shop: '1320px' },
    },
  },
}
