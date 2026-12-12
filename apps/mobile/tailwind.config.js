/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      // Sky/glass direction shared with the admin web: mist page, white cards, navy actions, saffron only for held or chosen seats.
      // Hex values used outside classes (icons, spinners) live in src/ui/theme.ts: keep the two in step.
      colors: {
        mist: '#eaf1f9',
        card: '#ffffff',
        line: '#d6e1ee',
        navy: { DEFAULT: '#0e2742', soft: '#34506f' },
        valley: { DEFAULT: '#3d6ea6', deep: '#2a5487' },
        haze: '#8db4dd',
        saffron: { DEFAULT: '#f2a23c', soft: '#fbd9a6', deep: '#9a5a0c' },
        muted: { DEFAULT: '#52688a', strong: '#34506f' },
        ok: '#15803d',
        bad: '#b91c1c',
      },
      fontFamily: {
        display: ['Unbounded_300Light'],
        'display-medium': ['Unbounded_500Medium'],
      },
      borderRadius: { card: '24px', sheet: '32px', pill: '999px' },
    },
  },
  plugins: [],
};
