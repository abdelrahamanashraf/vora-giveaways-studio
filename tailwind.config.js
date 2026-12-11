/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        vora: {
          navy: '#091933',
          deep: '#050C1A',
          midnight: '#0D2245',
          gold: '#E4B86B',
          goldLight: '#F4D59B',
          goldDark: '#B8833D',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"SF Pro Display"', 'system-ui', 'sans-serif'],
        arabic: ['"Cairo"', '"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
