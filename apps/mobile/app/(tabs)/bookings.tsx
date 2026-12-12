import type { BookingStatus } from '@druk/shared';
import { formatMoney, zonedTime } from '@druk/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { listMyBookings } from '../../src/lib/bookings';
import { errorMessage } from '../../src/lib/errors';
import { Heading, PillButton, Screen } from '../../src/ui';
import { COLOR } from '../../src/ui/theme';

/** All venues are in Bhutan today; bookings carry no zone of their own. */
const TZ = 'Asia/Thimphu';
const FILTERS: (BookingStatus | 'ALL')[] = ['CONFIRMED', 'PENDING', 'COMPLETED', 'CANCELLED', 'ALL'];
const STATUS_CHIP: Partial<Record<BookingStatus, string>> = {
  CONFIRMED: 'bg-ok/20 text-ok',
  PENDING: 'bg-saffron/20 text-saffron-deep',
  CANCELLED: 'bg-bad/20 text-bad',
  EXPIRED: 'bg-line text-muted',
  COMPLETED: 'bg-line text-muted-strong',
};
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ });

export default function MyBookings() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<BookingStatus | 'ALL'>('CONFIRMED');
  const bookings = useInfiniteQuery({
    queryKey: ['my-bookings', filter],
    queryFn: ({ pageParam }) => listMyBookings(filter === 'ALL' ? undefined : filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = bookings.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Screen>
      <FlatList
        data={items}
        keyExtractor={(b) => b.id}
        contentContainerClassName="gap-3 px-5 pt-6 pb-32"
        ListHeaderComponent={
          <View className="gap-5 pb-3">
            <Heading title={t('tabs.bookings')} />
            <View accessibilityRole="tablist" className="flex-row flex-wrap gap-2">
              {FILTERS.map((f) => (
                <Pressable
                  key={f}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: f === filter }}
                  onPress={() => setFilter(f)}
                  className={`rounded-pill px-4 py-2 ${f === filter ? 'bg-navy' : 'border border-line bg-card'}`}
                >
                  <Text className={`text-sm font-medium ${f === filter ? 'text-white' : 'text-muted-strong'}`}>
                    {f === 'ALL' ? t('home.all') : t(`bookingStatus.${f}`)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        }
        renderItem={({ item: b }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id, tz: TZ } })}
            className="flex-row items-center gap-4 rounded-card border border-line bg-card p-4"
          >
            <View className="w-16 items-center">
              <Text className="text-xs text-muted">{day(b.startTime).split(' ')[0]}</Text>
              <Text className="font-display text-xl text-navy">{zonedTime(b.startTime, TZ)}</Text>
            </View>
            <View className="flex-1 gap-1">
              <Text numberOfLines={1} className="text-base font-semibold text-navy">
                {b.title}
              </Text>
              <Text numberOfLines={1} className="text-xs text-muted">
                {b.venueName} · {day(b.startTime)}
              </Text>
              <Text numberOfLines={1} className="text-xs text-muted">
                {b.seats.some((s) => s.identifier === 'WHOLE') ? t('seats.wholeLabel') : b.seats.map((s) => s.identifier).join(', ')}
              </Text>
            </View>
            <View className="items-end gap-1">
              <Text className="text-base text-navy">{formatMoney(b.totalAmount, b.currency)}</Text>
              <Text className={`rounded-pill px-2 py-0.5 text-xs ${STATUS_CHIP[b.bookingStatus] ?? 'text-muted'}`}>
                {t(`bookingStatus.${b.bookingStatus}`)}
              </Text>
            </View>
          </Pressable>
        )}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (bookings.hasNextPage && !bookings.isFetchingNextPage) void bookings.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl
            tintColor={COLOR.valley}
            refreshing={bookings.isRefetching && !bookings.isFetchingNextPage}
            onRefresh={() => void bookings.refetch()}
          />
        }
        ListEmptyComponent={
          bookings.isPending ? (
            <ActivityIndicator color={COLOR.valley} className="py-10" />
          ) : bookings.isError ? (
            <View className="gap-4 py-10">
              <Text className="text-center text-base text-muted-strong">{errorMessage(t, bookings.error)}</Text>
              <PillButton kind="secondary" label={t('common.retry')} onPress={() => void bookings.refetch()} />
            </View>
          ) : (
            <Text className="py-10 text-center text-base text-muted">{t('bookings.empty')}</Text>
          )
        }
        ListFooterComponent={bookings.isFetchingNextPage ? <ActivityIndicator color={COLOR.valley} className="py-4" /> : undefined}
      />
    </Screen>
  );
}
