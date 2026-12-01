import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
    '../../packages/ui/src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        obsidian: {
          DEFAULT: '#111111',
          elevated: '#1A1918',
          surface: '#242220',
          border: '#2E2B27',
        },
        ivory: {
          DEFAULT: '#F5F0E6',
          card: '#EFE9DC',
          border: '#DDD4C3',
        },
        gold: {
          DEFAULT: '#C6A15B',
          hover: '#D4B26E',
          muted: 'rgba(198, 161, 91, 0.16)',
        },
        stone: {
          DEFAULT: '#77736C',
          light: '#A8A298',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        display: ['var(--font-manrope)', 'var(--font-jakarta)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;