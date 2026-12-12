import { Ionicons } from '@expo/vector-icons';
import { nextDay, type PublicVenue, zonedDayRange, zonedToday } from '@druk/shared';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getVenue, listUpcomingSchedules } from '../../src/lib/venues';
import { Screen } from '../../src/ui';
import { SkyHeader } from '../../src/ui/SkyHeader';
import { DayChips } from '../../src/ui/DayChips';
import { ShowtimeRow } from '../../src/ui/ShowtimeRow';
import { SlotGrid } from '../../src/ui/SlotGrid';
import { RetryState, StaleBanner } from '../../src/ui/LoadState';
import { VENUE_ICON } from '../../src/ui/VenueCard';
import { COLOR, venuePhoto } from '../../src/ui/theme';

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
  const insets = useSafeAreaInsets();
  const venue = useQuery({
    queryKey: ['venue', id],
    queryFn: () => getVenue(id),
  });

  return (
    <Screen bleed>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        onPress={() => router.back()}
        style={{ top: insets.top + 8 }}
        className="absolute left-4 z-10 h-11 w-11 items-center justify-center rounded-pill bg-white/90"
      >
        <Ionicons name="chevron-back" size={22} color={COLOR.navy} />
      </Pressable>
      {venue.data ? (
        <VenueBody venue={venue.data} />
      ) : venue.isError ? (
        <View className="flex-1 justify-center pt-16">
          <RetryState error={venue.error} retrying={venue.isFetching} onRetry={() => void venue.refetch()} />
        </View>
      ) : (
        <ActivityIndicator color={COLOR.valley} className="flex-1" />
      )}
    </Screen>
  );
}

function VenueBody({ venue }: { venue: PublicVenue }) {
  const { t } = useTranslation();
  const days = upcomingDays(venue.timezone);
  const [day, setDay] = useState(days[0]!);
  const range = {
    from: zonedDayRange(days[0]!, venue.timezone).from,
    to: zonedDayRange(days[DAYS - 1]!, venue.timezone).to,
  };
  const schedules = useQuery({
    queryKey: ['venue-schedules', venue.id, days[0]],
    queryFn: () => listUpcomingSchedules(venue.id, range.from, range.to),
  });
  const forDay = (schedules.data ?? []).filter((s) => zonedToday(venue.timezone, new Date(s.startTime)) === day && Date.parse(s.startTime) > Date.now());
  // Courts are booked whole (one seat per slot): a time grid reads better than one row per slot.
  const slotsOnly = venue.venueType !== 'CINEMA' && forDay.length > 0 && forDay.every((s) => s.totalCapacity === 1);

  return (
    <ScrollView contentContainerClassName="pb-16">
      <SkyHeader photo={venue.coverImageUrl ? { uri: venue.coverImageUrl } : venuePhoto(venue.venueType)} tall>
        <View className="gap-3 pt-14">
          <View className="flex-row items-center gap-1.5 self-start rounded-pill border border-white/40 bg-white/20 px-3 py-1.5">
            <Ionicons name={VENUE_ICON[venue.venueType]} size={14} color={COLOR.white} />
            <Text className="text-sm font-semibold text-white">{t(`venueType.${venue.venueType}`)}</Text>
          </View>
          <Text accessibilityRole="header" className="font-display text-3xl leading-[38px] text-white">
            {venue.name}
          </Text>
          <Text className="text-base text-white/85">
            {venue.location}, {venue.city}
          </Text>
        </View>
      </SkyHeader>
      <View className="-mt-10 gap-6 rounded-t-sheet bg-mist pt-6">
        {venue.description ? <Text className="px-6 text-base text-muted-strong">{venue.description}</Text> : null}

        <DayChips days={days} today={days[0]!} value={day} onChange={setDay} />

        <View className="gap-3 px-6">
          {schedules.data && schedules.isError ? <StaleBanner error={schedules.error} onRetry={() => void schedules.refetch()} /> : null}
          {!schedules.data ? (
            schedules.isError ? (
              <RetryState error={schedules.error} retrying={schedules.isFetching} onRetry={() => void schedules.refetch()} />
            ) : (
              <ActivityIndicator color={COLOR.valley} />
            )
          ) : forDay.length === 0 ? (
            <Text className="py-6 text-center text-base text-muted">{t('venue.nothingThatDay')}</Text>
          ) : slotsOnly ? (
            <SlotGrid slots={forDay} timeZone={venue.timezone} />
          ) : (
            forDay.map((s) => <ShowtimeRow key={s.id} schedule={s} timeZone={venue.timezone} />)
          )}
        </View>

        <View className="mx-6 gap-3 rounded-card border border-line bg-card p-5">
          <Text className="text-xs text-muted">{t('venue.refundPolicy')}</Text>
          {venue.refundPolicy.map((r) => (
            <Text key={r.hoursBefore} className="text-base text-navy">
              {r.hoursBefore === 0
                ? t('venue.refundRuleAnyTime', { percent: r.percent })
                : t('venue.refundRule', {
                    hours: r.hoursBefore,
                    percent: r.percent,
                  })}
            </Text>
          ))}
          <Text className="text-sm text-muted">{t('venue.refundAfter')}</Text>
        </View>
      </View>
    </ScrollView>
  );
}
