import type { TFunction } from 'i18next';
import { ApiError } from './session';

/** A translated, user-safe message for any thrown error (server messages are never shown as-is). */
export function errorMessage(t: TFunction, e: unknown): string {
  const code = e instanceof ApiError ? e.errorCode : 'INTERNAL_ERROR';
  return t(`errors.${code}`, { defaultValue: t('errors.generic') });
}
