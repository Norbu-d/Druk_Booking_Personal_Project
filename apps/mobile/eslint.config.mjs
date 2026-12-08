import base from '@druk/config/eslint';

export default [
  { ignores: ['.expo/**', '.expo-export-check/**', 'android/**', 'ios/**', 'expo-env.d.ts'] },
  ...base,
  // Expo/Metro/Babel config files are CommonJS by convention.
  { files: ['*.config.js', 'babel.config.js'], languageOptions: { sourceType: 'commonjs', globals: { module: 'writable', require: 'readonly', __dirname: 'readonly' } }, rules: { '@typescript-eslint/no-require-imports': 'off' } },
];
