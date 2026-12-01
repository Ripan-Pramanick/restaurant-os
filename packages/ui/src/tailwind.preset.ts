import type { Config } from 'tailwindcss';
import { BRAND_TOKENS } from './tokens';

export const restaurantOsTailwindPreset: Partial<Config> = {
  theme: {
    extend: {
      colors: {
        obsidian: {
          DEFAULT: BRAND_TOKENS.colors.obsidian,
          elevated: BRAND_TOKENS.colors.obsidianElevated,
          surface: BRAND_TOKENS.colors.obsidianSurface,
          border: BRAND_TOKENS.colors.obsidianBorder,
        },
        gold: {
          DEFAULT: BRAND_TOKENS.colors.champagneGold,
          hover: BRAND_TOKENS.colors.champagneGoldHover,
          muted: BRAND_TOKENS.colors.champagneGoldMuted,
        },
        ivory: {
          DEFAULT: BRAND_TOKENS.colors.ivory,
          card: BRAND_TOKENS.colors.ivoryCard,
          border: BRAND_TOKENS.colors.ivoryBorder,
        },
        stone: {
          DEFAULT: BRAND_TOKENS.colors.stone,
          light: BRAND_TOKENS.colors.stoneLight,
        },
      },
      fontFamily: {
        display: ['var(--font-manrope)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
      },
    },
  },
};