import type { Config } from 'tailwindcss';

// Brand = white + blue. Slate neutrals are used for text, borders and page background.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#EEF2FB',
          100: '#D6E0F5',
          200: '#AEC2EA',
          600: '#1434A4',
          700: '#1434A4',
          800: '#1434A4',
        },
      },
      fontFamily: {
        sans: ['Inter', 'IBM Plex Sans Arabic', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
} satisfies Config;
