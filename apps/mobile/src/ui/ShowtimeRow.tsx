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
      className={`flex-row gap-4 rounded-card border border-line bg-card p-4 active:opacity-80 ${soldOut ? 'opacity-60' : ''}`}
    >
      {showTitle && s.movieId ? <Poster url={s.posterUrl} size="sm" /> : null}
      <View className="flex-1 gap-1.5">
        <View className="flex-row items-baseline justify-between gap-3">
          <Text className="font-display text-2xl text-navy">{start}</Text>
          <Text className="text-base font-semibold text-navy">{formatMoney(s.price, s.currency)}</Text>
        </View>
        <Text numberOfLines={2} className="text-base font-semibold text-navy">
          {showTitle ? s.title : s.resourceName}
        </Text>
        <View className="flex-row items-center justify-between gap-3">
          <Text numberOfLines={1} className="flex-1 text-xs text-muted">
            {showTitle ? `${s.resourceName} · ` : ''}
            {t('venue.until', { time: zonedTime(s.endTime, timeZone) })}
          </Text>
          <Text className={`rounded-pill px-2.5 py-0.5 text-xs font-semibold ${soldOut ? 'bg-bad/10 text-bad' : 'bg-ok/10 text-ok'}`}>
            {soldOut ? t('venue.soldOut') : t('venue.left', { count: s.availableCount })}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}
