/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#faf1f2',
          100: '#f1dcdf', 
          200: '#e2b9bf',
          300: '#cd8b95',
          400: '#b15866',
          500: '#963546',
          600: '#7a1f2e',
          700: '#641825',
          800: '#4e131d',
          900: '#2a171c',
        }
      },
      fontFamily: {
        sans: ['Vazirmatn Variable', 'Tahoma', 'sans-serif'],
      }
    },
  },
  plugins: [],
}