import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import dz from './locales/dz.json';
import en from './locales/en.json';

export const SUPPORTED_LANGUAGES = ['en', 'dz'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

/** Device language if supported, else English. Missing dz keys fall back to English until translated. */
export function detectLanguage(): Language {
  const code = getLocales()[0]?.languageCode;
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(code ?? '') ? (code as Language) : 'en';
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, dz: { translation: dz } },
  lng: detectLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React already escapes
});

export default i18n;
