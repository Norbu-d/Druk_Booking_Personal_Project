import { getLocales } from 'expo-localization';
import * as SecureStore from 'expo-secure-store';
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

const LANGUAGE_KEY = 'language';

/** The language the person picked on Profile, if any (applied after start-up; device language until then). */
export async function restoreLanguage(): Promise<void> {
  const saved = await SecureStore.getItemAsync(LANGUAGE_KEY).catch(() => null);
  if (saved && (SUPPORTED_LANGUAGES as readonly string[]).includes(saved) && saved !== i18n.language) await i18n.changeLanguage(saved);
}

export async function setLanguage(language: Language): Promise<void> {
  await i18n.changeLanguage(language);
  await SecureStore.setItemAsync(LANGUAGE_KEY, language).catch(() => undefined);
}

const leafCount = (o: object): number => Object.values(o).reduce<number>((n, v) => n + (v && typeof v === 'object' ? leafCount(v) : 1), 0);

/** True while the Dzongkha file has fewer texts than English (untranslated text shows in English). */
export const dzongkhaIncomplete = leafCount(dz) < leafCount(en);
