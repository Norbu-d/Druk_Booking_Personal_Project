import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { errorMessage } from '../lib/errors';
import { ApiError } from '../lib/session';
import { PillButton } from './index';

const isOffline = (e: unknown) => e instanceof ApiError && e.errorCode === 'NETWORK';

/** Nothing to show yet and the load failed: a calm message with one retry button (no red, no codes). */
export function RetryState({ error, onRetry, retrying }: { error: unknown; onRetry: () => void; retrying?: boolean }) {
  const { t } = useTranslation();
  const offline = isOffline(error);
  return (
    <View className="items-center gap-4 px-6 py-10">
      <Ionicons name={offline ? 'cloud-offline-outline' : 'refresh-circle-outline'} size={40} color="#8a8a80" />
      <Text className="text-center text-base text-muted-strong">{offline ? t('offline.nothingSaved') : errorMessage(t, error)}</Text>
      <PillButton kind="secondary" label={t('common.retry')} busy={retrying} onPress={onRetry} />
    </View>
  );
}

/** Saved data is on screen but the refresh failed: a small strip instead of replacing the content. */
export function StaleBanner({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  if (!error) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${isOffline(error) ? t('offline.showingSaved') : t('offline.couldNotRefresh')} ${t('common.retry')}`}
      onPress={onRetry}
      className="mx-5 flex-row items-center gap-2 rounded-pill border border-ink-line bg-ink-raised px-4 py-2"
    >
      <Ionicons name={isOffline(error) ? 'cloud-offline-outline' : 'alert-circle-outline'} size={16} color="#8a8a80" />
      <Text className="flex-1 text-sm text-muted-strong">{isOffline(error) ? t('offline.showingSaved') : t('offline.couldNotRefresh')}</Text>
      <Text className="text-sm text-accent">{t('common.retry')}</Text>
    </Pressable>
  );
}
