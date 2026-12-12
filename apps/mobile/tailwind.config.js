/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      // Mobile visual direction (phase 5): near-black base, warm amber accent, translucent dark cards.
      colors: {
        ink: { DEFAULT: '#0b0b09', raised: '#161612', line: '#2a2a24' },
        glow: '#3a3418',
        accent: { DEFAULT: '#f5b82e', soft: '#fcd77a', deep: '#c98f0a' },
        muted: { DEFAULT: '#9a9a8f', strong: '#c9c9bf' },
        ok: '#34d399',
        bad: '#f87171',
      },
      borderRadius: { card: '24px', pill: '999px' },
      fontSize: { hero: ['44px', { lineHeight: '48px', fontWeight: '300' }] },
    },
  },
  plugins: [],
};
