import { Ionicons } from '@expo/vector-icons';
import { formatMoney, nextDay, type PublicVenue, type Schedule, zonedDayRange, zonedTime, zonedToday } from '@druk/shared';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { errorMessage } from '../../src/lib/errors';
import { getVenue, listUpcomingSchedules } from '../../src/lib/venues';
import { PillButton, Screen } from '../../src/ui';
import { VENUE_ICON } from '../../src/ui/VenueCard';

const DAYS = 7;

/** The next DAYS venue-local dates, starting today. */
function upcomingDays(timeZone: string): string[] {
  const days = [zonedToday(timeZone)];
  while (days.length < DAYS) days.push(nextDay(days[days.length - 1]!));
  return days;
}

export default function VenueDetail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const venue = useQuery({ queryKey: ['venue', id], queryFn: () => getVenue(id) });

  return (
    <Screen>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => router.back()} className="absolute left-4 top-12 z-10 h-11 w-11 items-center justify-center rounded-pill bg-ink-raised/90">
        <Ionicons name="chevron-back" size={22} color="#ffffff" />
      </Pressable>
      {venue.isPending ? (
        <ActivityIndicator color="#f5b82e" className="flex-1" />
      ) : venue.isError ? (
        <View className="flex-1 justify-center gap-4 px-6">
          <Text className="text-center text-base text-muted-strong">{errorMessage(t, venue.error)}</Text>
          <PillButton kind="secondary" label={t('common.retry')} onPress={() => void venue.refetch()} />
        </View>
      ) : (
        <VenueBody venue={venue.data} />
      )}
    </Screen>
  );
}

function VenueBody({ venue }: { venue: PublicVenue }) {
  const { t } = useTranslation();
  const days = upcomingDays(venue.timezone);
  const [day, setDay] = useState(days[0]!);
  const range = { from: zonedDayRange(days[0]!, venue.timezone).from, to: zonedDayRange(days[DAYS - 1]!, venue.timezone).to };
  const schedules = useQuery({ queryKey: ['venue-schedules', venue.id, days[0]], queryFn: () => listUpcomingSchedules(venue.id, range.from, range.to) });
  const forDay = (schedules.data ?? []).filter((s) => zonedToday(venue.timezone, new Date(s.startTime)) === day && Date.parse(s.startTime) > Date.now());

  const dayLabel = (d: string, i: number) =>
    i === 0 ? t('venue.today') : i === 1 ? t('venue.tomorrow') : new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });

  return (
    <ScrollView contentContainerClassName="gap-6 pb-16">
      {venue.coverImageUrl ? (
        <Image source={{ uri: venue.coverImageUrl }} className="h-56 w-full" resizeMode="cover" />
      ) : (
        <View className="h-56 w-full items-center justify-center bg-glow/40">
          <Ionicons name={VENUE_ICON[venue.venueType]} size={56} color="#f5b82e" />
        </View>
      )}
      <View className="gap-2 px-6">
        <Text className="text-xs uppercase tracking-widest text-accent">{t(`venueType.${venue.venueType}`)}</Text>
        <Text accessibilityRole="header" className="text-4xl font-light text-white">
          {venue.name}
        </Text>
        <Text className="text-base text-muted">
          {venue.location}, {venue.city}
        </Text>
        {venue.description ? <Text className="text-base text-muted-strong">{venue.description}</Text> : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-6" accessibilityRole="tablist">
        {days.map((d, i) => {
          const active = d === day;
          return (
            <Pressable
              key={d}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setDay(d)}
              className={`rounded-pill px-4 py-2 ${active ? 'bg-accent' : 'border border-ink-line bg-ink-raised'}`}
            >
              <Text className={`text-sm font-medium ${active ? 'text-ink' : 'text-muted-strong'}`}>{dayLabel(d, i)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View className="gap-3 px-6">
        {schedules.isPending ? (
          <ActivityIndicator color="#f5b82e" />
        ) : schedules.isError ? (
          <View className="gap-3">
            <Text className="text-center text-base text-muted-strong">{errorMessage(t, schedules.error)}</Text>
            <PillButton kind="secondary" label={t('common.retry')} onPress={() => void schedules.refetch()} />
          </View>
        ) : forDay.length === 0 ? (
          <Text className="py-6 text-center text-base text-muted">{t('venue.nothingThatDay')}</Text>
        ) : (
          forDay.map((s) => <ScheduleRow key={s.id} schedule={s} timeZone={venue.timezone} />)
        )}
      </View>

      <View className="mx-6 gap-3 rounded-card border border-ink-line bg-ink-raised p-5">
        <Text className="text-xs text-muted">{t('venue.refundPolicy')}</Text>
        {venue.refundPolicy.map((r) => (
          <Text key={r.hoursBefore} className="text-base text-white">
            {r.hoursBefore === 0 ? t('venue.refundRuleAnyTime', { percent: r.percent }) : t('venue.refundRule', { hours: r.hoursBefore, percent: r.percent })}
          </Text>
        ))}
        <Text className="text-sm text-muted">{t('venue.refundAfter')}</Text>
      </View>
    </ScrollView>
  );
}

function ScheduleRow({ schedule: s, timeZone }: { schedule: Schedule; timeZone: string }) {
  const { t } = useTranslation();
  const soldOut = s.availableCount === 0;
  return (
    <Pressable
      disabled={soldOut}
      onPress={() => router.push({ pathname: '/schedule/[id]', params: { id: s.id, tz: timeZone } })}
      accessibilityRole="button"
      accessibilityState={{ disabled: soldOut }}
      accessibilityLabel={`${zonedTime(s.startTime, timeZone)} ${s.title}, ${formatMoney(s.price, s.currency)}, ${soldOut ? t('venue.soldOut') : t('venue.left', { count: s.availableCount })}`}
      className="flex-row items-center gap-4 rounded-card border border-ink-line bg-ink-raised p-4"
    >
      <Text className="w-20 text-2xl font-light text-white">{zonedTime(s.startTime, timeZone)}</Text>
      <View className="flex-1 gap-1">
        <Text numberOfLines={1} className="text-base font-semibold text-white">
          {s.title}
        </Text>
        <Text numberOfLines={1} className="text-xs text-muted">
          {s.resourceName} · {t('venue.until', { time: zonedTime(s.endTime, timeZone) })}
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
