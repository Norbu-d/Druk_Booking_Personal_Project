import { Ionicons } from '@expo/vector-icons';
import { type Booking, formatMoney, zonedTime } from '@druk/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { cancelBooking, getBooking, newIdempotencyKey } from '../../src/lib/bookings';
import { errorMessage } from '../../src/lib/errors';
import { Message, PillButton, Screen } from '../../src/ui';

const day = (iso: string, timeZone: string) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone });

/** A booking: while held, a countdown and the refund rules the customer accepts by paying. */
export default function BookingPage() {
  const { t } = useTranslation();
  const { id, tz } = useLocalSearchParams<{ id: string; tz?: string }>();
  const booking = useQuery({ queryKey: ['booking', id], queryFn: () => getBooking(id) });

  return (
    <Screen>
      <View className="flex-row items-center px-4 pt-4">
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => router.back()} className="h-11 w-11 items-center justify-center rounded-pill bg-ink-raised">
          <Ionicons name="chevron-back" size={22} color="#ffffff" />
        </Pressable>
      </View>
      {booking.isPending ? (
        <ActivityIndicator color="#f5b82e" className="flex-1" />
      ) : booking.isError ? (
        <View className="flex-1 justify-center gap-4 px-6">
          <Text className="text-center text-base text-muted-strong">{errorMessage(t, booking.error)}</Text>
          <PillButton kind="secondary" label={t('common.retry')} onPress={() => void booking.refetch()} />
        </View>
      ) : (
        <Summary booking={booking.data} timeZone={tz ?? 'Asia/Thimphu'} />
      )}
    </Screen>
  );
}

function useSecondsLeft(until: string | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [until]);
  return until ? Math.max(0, Math.floor((Date.parse(until) - now) / 1_000)) : null;
}

function Summary({ booking: b, timeZone }: { booking: Booking; timeZone: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const held = b.bookingStatus === 'PENDING';
  const left = useSecondsLeft(held ? b.expiresAt : null);
  const expired = held && left === 0;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cancelKey = useRef(newIdempotencyKey());

  const release = async () => {
    setBusy(true);
    setError(null);
    try {
      queryClient.setQueryData(['booking', b.id], await cancelBooking(b.id, cancelKey.current));
      router.back();
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerClassName="gap-6 px-6 pb-16 pt-6">
      <View className="gap-2">
        <Text className="text-xs uppercase tracking-widest text-accent">{b.venueName}</Text>
        <Text accessibilityRole="header" className="text-4xl font-light text-white">
          {b.title}
        </Text>
        <Text className="text-base text-muted">
          {day(b.startTime, timeZone)} · {zonedTime(b.startTime, timeZone)}–{zonedTime(b.endTime, timeZone)}
        </Text>
      </View>

      {held ? (
        <View accessibilityLiveRegion="polite" className={`rounded-card border p-5 ${expired ? 'border-bad/60' : 'border-accent/60'} bg-ink-raised`}>
          <Text className="text-xs text-muted">{expired ? t('booking.holdEnded') : t('booking.heldFor')}</Text>
          <Text className="text-hero text-white">
            {Math.floor((left ?? 0) / 60)}:{String((left ?? 0) % 60).padStart(2, '0')}
          </Text>
        </View>
      ) : (
        <Text className="text-base text-muted-strong">{t(`bookingStatus.${b.bookingStatus}`)}</Text>
      )}

      <View className="gap-3 rounded-card border border-ink-line bg-ink-raised p-5">
        {b.seats.map((s) => (
          <View key={s.seatId} className="flex-row justify-between">
            <Text className="text-base text-white">{s.identifier === 'WHOLE' ? t('seats.wholeLabel') : t('booking.seat', { seat: s.identifier })}</Text>
            <Text className="text-base text-white">{formatMoney(s.price, b.currency)}</Text>
          </View>
        ))}
        <View className="h-px bg-ink-line" />
        <View className="flex-row items-end justify-between">
          <Text className="text-xs text-muted">{t('booking.total')}</Text>
          <Text className="text-3xl font-light text-white">{formatMoney(b.totalAmount, b.currency)}</Text>
        </View>
      </View>

      <View className="gap-2 rounded-card border border-ink-line bg-ink-raised p-5">
        <Text className="text-xs text-muted">{t('venue.refundPolicy')}</Text>
        {b.refundPolicy.map((r) => (
          <Text key={r.hoursBefore} className="text-base text-white">
            {r.hoursBefore === 0 ? t('venue.refundRuleAnyTime', { percent: r.percent }) : t('venue.refundRule', { hours: r.hoursBefore, percent: r.percent })}
          </Text>
        ))}
        <Text className="text-sm text-muted">{t('venue.refundAfter')}</Text>
      </View>

      <Message tone="error" text={error} />
      {held && !expired ? (
        <View className="gap-3">
          <Text className="text-center text-sm text-muted">{t('booking.paymentNext')}</Text>
          <PillButton kind="secondary" label={t('booking.release')} onPress={release} busy={busy} />
        </View>
      ) : null}
      {expired ? <PillButton kind="secondary" label={t('booking.pickAgain')} onPress={() => router.back()} /> : null}
    </ScrollView>
  );
}
