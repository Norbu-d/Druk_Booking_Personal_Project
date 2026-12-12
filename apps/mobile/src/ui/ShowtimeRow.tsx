import { formatMoney, type Schedule, zonedTime } from '@druk/shared';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { Poster } from './Poster';

/** One bookable showtime or slot; opens the seat map. On a film's own page the title is left out. */
export function ShowtimeRow({ schedule: s, timeZone, showTitle = true }: { schedule: Schedule; timeZone: string; showTitle?: boolean }) {
  const { t } = useTranslation();
  const soldOut = s.availableCount === 0;
  const start = zonedTime(s.startTime, timeZone);
  return (
    <Pressable
      disabled={soldOut}
      onPress={() => router.push({ pathname: '/schedule/[id]', params: { id: s.id, tz: timeZone } })}
      accessibilityRole="button"
      accessibilityState={{ disabled: soldOut }}
      accessibilityLabel={`${start} ${showTitle ? s.title : s.resourceName}, ${formatMoney(s.price, s.currency)}, ${soldOut ? t('venue.soldOut') : t('venue.left', { count: s.availableCount })}`}
      className="flex-row items-center gap-4 rounded-card border border-ink-line bg-ink-raised p-4"
    >
      {showTitle && s.movieId ? <Poster url={s.posterUrl} size="sm" /> : null}
      <Text className="w-20 text-2xl font-light text-white">{start}</Text>
      <View className="flex-1 gap-1">
        <Text numberOfLines={1} className="text-base font-semibold text-white">
          {showTitle ? s.title : s.resourceName}
        </Text>
        <Text numberOfLines={1} className="text-xs text-muted">
          {showTitle ? `${s.resourceName} · ` : ''}
          {t('venue.until', { time: zonedTime(s.endTime, timeZone) })}
        </Text>
      </View>
      <View className="items-end gap-1">
        <Text className="text-base text-white">{formatMoney(s.price, s.currency)}</Text>
        <Text className={`rounded-pill px-2 py-0.5 text-xs ${soldOut ? 'bg-bad/20 text-bad' : 'bg-ok/20 text-ok'}`}>
          {soldOut ? t('venue.soldOut') : t('venue.left', { count: s.availableCount })}
        </Text>
      </View>
    </Pressable>
  );
}
