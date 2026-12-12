import { Ionicons } from '@expo/vector-icons';
import { formatMoney, MAX_SEATS_PER_BOOKING, type ScheduleDetail, type Seat, zonedTime } from '@druk/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { getSchedule, holdSeats, newIdempotencyKey } from '../../src/lib/bookings';
import { errorMessage } from '../../src/lib/errors';
import { applySeatUpdate, isWholeResource, keepAvailable, seatRows, toggleSeat } from '../../src/lib/seatMap';
import { subscribeSeats } from '../../src/lib/seatSocket';
import { ApiError } from '../../src/lib/session';
import { Message, PillButton, Screen } from '../../src/ui';
import { COLOR } from '../../src/ui/theme';

const SEAT_STYLE: Record<Seat['state'] | 'SELECTED', string> = {
  AVAILABLE: 'border border-ok/70 bg-card',
  SELECTED: 'bg-saffron',
  LOCKED: 'bg-saffron-soft',
  BOOKED: 'bg-line',
};

/** Seat map with live states; courts (one WHOLE seat) book the slot. Holding leads to the booking screen. */
export default function SchedulePage() {
  const { t } = useTranslation();
  const { id, tz } = useLocalSearchParams<{ id: string; tz?: string }>();
  const timeZone = tz ?? 'Asia/Thimphu';
  const queryClient = useQueryClient();
  const [polling, setPolling] = useState(false);
  const schedule = useQuery({ queryKey: ['schedule', id], queryFn: () => getSchedule(id), refetchInterval: polling ? 10_000 : false });

  useEffect(
    () =>
      subscribeSeats(id, {
        onJoined: () => {
          setPolling(false);
          void queryClient.invalidateQueries({ queryKey: ['schedule', id] });
        },
        onUpdate: (update) => queryClient.setQueryData<ScheduleDetail>(['schedule', id], (d) => (d ? applySeatUpdate(d, update) : d)),
        onUnavailable: () => setPolling(true),
      }),
    [id, queryClient],
  );

  return (
    <Screen>
      <View className="flex-row items-center gap-3 px-4 pt-4">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          onPress={() => router.back()}
          className="h-11 w-11 items-center justify-center rounded-pill bg-card"
        >
          <Ionicons name="chevron-back" size={22} color={COLOR.navy} />
        </Pressable>
        {schedule.data ? (
          <View className="flex-1">
            <Text numberOfLines={1} className="text-lg font-semibold text-navy">
              {schedule.data.title}
            </Text>
            <Text className="text-xs text-muted">
              {schedule.data.resourceName} · {zonedTime(schedule.data.startTime, timeZone)}–{zonedTime(schedule.data.endTime, timeZone)}
            </Text>
          </View>
        ) : null}
      </View>
      {schedule.isPending ? (
        <ActivityIndicator color={COLOR.valley} className="flex-1" />
      ) : schedule.isError ? (
        <View className="flex-1 justify-center gap-4 px-6">
          <Text className="text-center text-base text-muted-strong">{errorMessage(t, schedule.error)}</Text>
          <PillButton kind="secondary" label={t('common.retry')} onPress={() => void schedule.refetch()} />
        </View>
      ) : (
        <Picker detail={schedule.data} timeZone={timeZone} onTaken={() => void schedule.refetch()} />
      )}
    </Screen>
  );
}

function Picker({ detail, timeZone, onTaken }: { detail: ScheduleDetail; timeZone: string; onTaken: () => void }) {
  const { t } = useTranslation();
  const whole = isWholeResource(detail.seats);
  const [picked, setPicked] = useState<string[]>([]);
  // Seats someone else took since they were picked drop out of the selection.
  const selected = keepAvailable(picked, detail.seats);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef<{ seats: string; key: string } | null>(null);

  const chosen = whole ? detail.seats.filter((s) => s.state === 'AVAILABLE') : detail.seats.filter((s) => selected.includes(s.id));
  const total = chosen.reduce((n, s) => n + s.price, 0);

  const hold = async () => {
    if (chosen.length === 0) return;
    const ids = chosen.map((s) => s.id);
    // Same seats = same action: a retry after a dropped connection replays instead of holding twice.
    const signature = [...ids].sort().join(',');
    if (key.current?.seats !== signature) key.current = { seats: signature, key: newIdempotencyKey() };
    setBusy(true);
    setError(null);
    try {
      const booking = await holdSeats(detail.id, ids, key.current.key);
      router.replace({ pathname: '/booking/[id]', params: { id: booking.id, tz: timeZone } });
    } catch (e) {
      setError(errorMessage(t, e));
      if (e instanceof ApiError && e.errorCode === 'SEAT_LOCKED') onTaken();
    } finally {
      setBusy(false);
    }
  };

  if (whole) {
    const seat = detail.seats[0]!;
    return (
      <View className="flex-1 justify-center gap-6 px-6">
        <View className="gap-2 rounded-card border border-line bg-card p-6">
          <Text className="text-xs text-muted">{t('seats.wholeLabel')}</Text>
          <Text className="text-hero text-navy">{formatMoney(seat.price, detail.currency)}</Text>
          <Text className={seat.state === 'AVAILABLE' ? 'text-ok' : 'text-bad'}>{seat.state === 'AVAILABLE' ? t('seats.free') : t('seats.taken')}</Text>
        </View>
        <Message tone="error" text={error} />
        {seat.state === 'AVAILABLE' ? <PillButton label={t('seats.bookSlot')} onPress={hold} busy={busy} /> : null}
      </View>
    );
  }

  const types = [...new Map(detail.seats.map((s) => [s.seatType, s.price])).entries()];
  return (
    <View className="flex-1">
      <ScrollView contentContainerClassName="gap-6 px-4 pb-48 pt-6">
        <View className="items-center gap-1">
          <View className="h-1.5 w-3/4 rounded-pill bg-valley/60" />
          <Text className="text-xs text-muted">{t('seats.screen')}</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="mx-auto">
          <View className="gap-2">
            {seatRows(detail.seats).map((row) => (
              <View key={row.label} className="flex-row items-center gap-1.5">
                <Text className="w-6 text-center text-xs text-muted">{row.label}</Text>
                {row.seats.map((seat) => {
                  const isSelected = selected.includes(seat.id);
                  return (
                    <Pressable
                      key={seat.id}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`${seat.identifier}, ${t(`seatType.${seat.seatType}`)}, ${formatMoney(seat.price, detail.currency)}, ${t(`seatState.${seat.state}`)}`}
                      accessibilityState={{ checked: isSelected, disabled: seat.state !== 'AVAILABLE' }}
                      disabled={seat.state !== 'AVAILABLE' && !isSelected}
                      onPress={() => setPicked(toggleSeat(selected, seat))}
                      className={`h-7 w-7 items-center justify-center rounded-md ${SEAT_STYLE[isSelected ? 'SELECTED' : seat.state]} ${seat.seatType !== 'STANDARD' ? 'rounded-t-xl' : ''}`}
                    >
                      <Text className={`text-[9px] ${isSelected ? 'font-semibold text-navy' : 'text-muted'}`}>{seat.identifier.replace(row.label, '')}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
        <View className="flex-row flex-wrap justify-center gap-4">
          {(['AVAILABLE', 'SELECTED', 'LOCKED', 'BOOKED'] as const).map((s) => (
            <View key={s} className="flex-row items-center gap-1.5">
              <View className={`h-3.5 w-3.5 rounded ${SEAT_STYLE[s]}`} />
              <Text className="text-xs text-muted">{t(`seatState.${s}`)}</Text>
            </View>
          ))}
        </View>
        <View className="gap-1">
          {types.map(([type, price]) => (
            <Text key={type} className="text-center text-xs text-muted">
              {t(`seatType.${type}`)} · {formatMoney(price, detail.currency)}
            </Text>
          ))}
        </View>
      </ScrollView>
      <View className="absolute inset-x-4 bottom-6 gap-3 rounded-card border border-line bg-card p-5">
        <View className="flex-row items-end justify-between">
          <View className="flex-1">
            <Text className="text-xs text-muted">{t('seats.selected', { count: selected.length, max: MAX_SEATS_PER_BOOKING })}</Text>
            <Text numberOfLines={1} className="text-base text-navy">
              {chosen.map((s) => s.identifier).join(', ') || t('seats.tapToPick')}
            </Text>
          </View>
          <Text className="font-display text-2xl text-navy">{formatMoney(total, detail.currency)}</Text>
        </View>
        <Message tone="error" text={error} />
        {selected.length > 0 ? <PillButton label={t('seats.hold')} onPress={hold} busy={busy} /> : null}
      </View>
    </View>
  );
}
