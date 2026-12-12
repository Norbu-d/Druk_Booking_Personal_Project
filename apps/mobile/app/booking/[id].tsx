import { Ionicons } from '@expo/vector-icons';
import { type Booking, formatMoney, type PaymentMethod, refundFor, zonedTime } from '@druk/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, AppState, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { cancelBooking, getBooking, newIdempotencyKey } from '../../src/lib/bookings';
import { errorMessage } from '../../src/lib/errors';
import { completeMockPayment, getPaymentMethods, initiatePayment, verifyPayment } from '../../src/lib/payments';
import { ApiError } from '../../src/lib/session';
import { QrCode } from '../../src/ui/QrCode';
import { Message, PillButton, Screen } from '../../src/ui';
import { COLOR } from '../../src/ui/theme';

const day = (iso: string, timeZone: string) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone });

/** A booking: while held, a countdown and the refund rules the customer accepts by paying. */
export default function BookingPage() {
  const { t } = useTranslation();
  const { id, tz } = useLocalSearchParams<{ id: string; tz?: string }>();
  const [confirming, setConfirming] = useState(false);
  const booking = useQuery({
    queryKey: ['booking', id],
    queryFn: () => getBooking(id),
    // While a payment is being confirmed, check every 2 s until the booking leaves PENDING.
    refetchInterval: (q) => (confirming && q.state.data?.bookingStatus === 'PENDING' ? 2_000 : false),
  });

  return (
    <Screen>
      <View className="flex-row items-center px-4 pt-4">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          onPress={() => router.back()}
          className="h-11 w-11 items-center justify-center rounded-pill bg-card"
        >
          <Ionicons name="chevron-back" size={22} color={COLOR.navy} />
        </Pressable>
      </View>
      {booking.isPending ? (
        <ActivityIndicator color={COLOR.valley} className="flex-1" />
      ) : booking.isError ? (
        <View className="flex-1 justify-center gap-4 px-6">
          <Text className="text-center text-base text-muted-strong">{errorMessage(t, booking.error)}</Text>
          <PillButton kind="secondary" label={t('common.retry')} onPress={() => void booking.refetch()} />
        </View>
      ) : (
        <Summary booking={booking.data} timeZone={tz ?? 'Asia/Thimphu'} confirming={confirming} onConfirming={setConfirming} />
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

function Summary({
  booking: b,
  timeZone,
  confirming,
  onConfirming,
}: {
  booking: Booking;
  timeZone: string;
  confirming: boolean;
  onConfirming: (on: boolean) => void;
}) {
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
        <Text className="text-sm font-semibold text-valley-deep">{b.venueName}</Text>
        <Text accessibilityRole="header" className="font-display text-3xl leading-[38px] text-navy">
          {b.title}
        </Text>
        <Text className="text-base text-muted">
          {day(b.startTime, timeZone)} · {zonedTime(b.startTime, timeZone)}–{zonedTime(b.endTime, timeZone)}
        </Text>
      </View>

      {held ? (
        <View accessibilityLiveRegion="polite" className={`rounded-card border p-5 ${expired ? 'border-bad/60' : 'border-saffron'} bg-card`}>
          <Text className="text-xs text-muted">{expired ? t('booking.holdEnded') : t('booking.heldFor')}</Text>
          <Text className="text-hero text-navy">
            {Math.floor((left ?? 0) / 60)}:{String((left ?? 0) % 60).padStart(2, '0')}
          </Text>
        </View>
      ) : b.bookingStatus === 'CONFIRMED' && b.qrToken ? (
        <View className="items-center gap-3 rounded-card border border-ok/50 bg-card p-6">
          <QrCode value={b.qrToken} />
          <Text className="text-center text-base text-navy">{b.qrUsedAt ? t('booking.ticketUsed') : t('booking.showAtEntrance')}</Text>
        </View>
      ) : (
        <Text className="text-base text-muted-strong">{t(`bookingStatus.${b.bookingStatus}`)}</Text>
      )}

      <View className="gap-3 rounded-card border border-line bg-card p-5">
        {b.seats.map((s) => (
          <View key={s.seatId} className="flex-row justify-between">
            <Text className="text-base text-navy">{s.identifier === 'WHOLE' ? t('seats.wholeLabel') : t('booking.seat', { seat: s.identifier })}</Text>
            <Text className="text-base text-navy">{formatMoney(s.price, b.currency)}</Text>
          </View>
        ))}
        <View className="h-px bg-line" />
        <View className="flex-row items-end justify-between">
          <Text className="text-xs text-muted">{t('booking.total')}</Text>
          <Text className="font-display text-2xl text-navy">{formatMoney(b.totalAmount, b.currency)}</Text>
        </View>
      </View>

      <View className="gap-2 rounded-card border border-line bg-card p-5">
        <Text className="text-xs text-muted">{t('venue.refundPolicy')}</Text>
        {b.refundPolicy.map((r) => (
          <Text key={r.hoursBefore} className="text-base text-navy">
            {r.hoursBefore === 0 ? t('venue.refundRuleAnyTime', { percent: r.percent }) : t('venue.refundRule', { hours: r.hoursBefore, percent: r.percent })}
          </Text>
        ))}
        <Text className="text-sm text-muted">{t('venue.refundAfter')}</Text>
      </View>

      <Message tone="error" text={error} />
      {held && !expired ? (
        <View className="gap-3">
          <Checkout booking={b} confirming={confirming} onConfirming={onConfirming} />
          {confirming ? null : <PillButton kind="secondary" label={t('booking.release')} onPress={release} busy={busy} />}
        </View>
      ) : null}
      {expired ? <PillButton kind="secondary" label={t('booking.pickAgain')} onPress={() => router.back()} /> : null}
      {b.bookingStatus === 'CONFIRMED' && !b.qrUsedAt && Date.parse(b.startTime) > Date.now() ? <CancelPaid booking={b} /> : null}
      {b.bookingStatus === 'PENDING' ? null : (
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/support/new', params: { bookingId: b.id, title: b.title } })}
          className="py-2"
        >
          <Text className="text-center text-sm text-valley-deep">{t('support.helpWithBooking')}</Text>
        </Pressable>
      )}
      {b.bookingStatus === 'CANCELLED' && b.refundAmount > 0 ? (
        <Text className="text-center text-sm text-muted-strong">
          {t(b.refundPending ? 'booking.refundPending' : 'booking.refunded', { amount: formatMoney(b.refundAmount, b.currency) })}
        </Text>
      ) : null}
    </ScrollView>
  );
}

const METHOD_LABEL: Record<PaymentMethod, string> = { MOCK: 'Test payment', STRIPE: 'Card', MBOB: 'mBoB', BNB: 'BNB mPay', PAY2GO: 'Pay2Go', CASH: 'Cash' };

/** Pay for a held booking with a method the server has on; the booking confirms when the provider reports it paid. */
function Checkout({ booking: b, confirming, onConfirming }: { booking: Booking; confirming: boolean; onConfirming: (on: boolean) => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const methods = useQuery({ queryKey: ['payment-methods'], queryFn: getPaymentMethods, staleTime: 5 * 60_000 });
  const [picked, setPicked] = useState<PaymentMethod | null>(null);
  const method = picked ?? methods.data?.[0] ?? null;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const paymentId = useRef<string | null>(null);
  // One key per attempt; kept only when the outcome is unknown (network failure), so the retry replays it.
  const attempt = useRef<{ method: PaymentMethod; key: string } | null>(null);

  // Back from the provider page: ask the API to check with the provider, then keep polling the booking.
  useEffect(() => {
    if (!confirming) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !paymentId.current) return;
      void verifyPayment(paymentId.current)
        .catch(() => undefined)
        .finally(() => void queryClient.invalidateQueries({ queryKey: ['booking', b.id] }));
    });
    return () => sub.remove();
  }, [confirming, b.id, queryClient]);

  const pay = async () => {
    if (!method) return;
    if (attempt.current?.method !== method) attempt.current = { method, key: newIdempotencyKey() };
    setBusy(true);
    setError(null);
    try {
      const payment = await initiatePayment(b.id, method, attempt.current.key);
      attempt.current = null;
      paymentId.current = payment.id;
      onConfirming(true);
      if (payment.nextAction.type === 'mock') await completeMockPayment(payment.id);
      else if (payment.nextAction.type === 'redirect') await Linking.openURL(payment.nextAction.url);
      await queryClient.invalidateQueries({ queryKey: ['booking', b.id] });
    } catch (e) {
      if (!(e instanceof ApiError && e.errorCode === 'NETWORK')) attempt.current = null;
      onConfirming(false);
      setError(errorMessage(t, e));
      // Provider down: the hold was extended once; show the new end time.
      if (e instanceof ApiError && e.errorCode === 'PAYMENT_PROVIDER_UNAVAILABLE') await queryClient.invalidateQueries({ queryKey: ['booking', b.id] });
    } finally {
      setBusy(false);
    }
  };

  if (confirming) {
    return (
      <View accessibilityLiveRegion="polite" className="items-center gap-3 py-4">
        <ActivityIndicator color={COLOR.valley} />
        <Text className="text-center text-base text-muted-strong">{t('booking.confirming')}</Text>
        <Pressable accessibilityRole="button" onPress={() => onConfirming(false)}>
          <Text className="text-sm text-valley-deep">{t('booking.payAgain')}</Text>
        </Pressable>
      </View>
    );
  }
  if (methods.isPending) return <ActivityIndicator color={COLOR.valley} />;
  if (methods.isError) return <Message tone="error" text={errorMessage(t, methods.error)} />;
  if (methods.data.length === 0) return <Text className="text-center text-sm text-muted">{t('booking.noMethods')}</Text>;

  return (
    <View className="gap-3">
      <Text className="text-xs text-muted">{t('booking.payWith')}</Text>
      <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
        {methods.data.map((m) => (
          <Pressable
            key={m}
            accessibilityRole="radio"
            accessibilityState={{ checked: m === method }}
            onPress={() => setPicked(m)}
            className={`rounded-pill px-4 py-2 ${m === method ? 'bg-navy' : 'border border-line bg-card'}`}
          >
            <Text className={`text-sm font-medium ${m === method ? 'text-white' : 'text-muted-strong'}`}>{METHOD_LABEL[m]}</Text>
          </Pressable>
        ))}
      </View>
      <Text className="text-xs text-muted">{t('booking.consent')}</Text>
      <Message tone="error" text={error} />
      <PillButton label={t('booking.pay', { amount: formatMoney(b.totalAmount, b.currency) })} onPress={pay} busy={busy} />
    </View>
  );
}

/** Cancel a paid booking: the refund follows the policy accepted when booking (preview shown first). */
function CancelPaid({ booking: b }: { booking: Booking }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef(newIdempotencyKey());
  const refund = refundFor(b.refundPolicy, b.totalAmount, Date.parse(b.startTime) - Date.now());

  const cancel = async () => {
    setBusy(true);
    setError(null);
    try {
      queryClient.setQueryData(['booking', b.id], await cancelBooking(b.id, key.current));
      await queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };
  const confirm = () =>
    Alert.alert(t('booking.cancelTitle'), t('booking.cancelBody', { amount: formatMoney(refund, b.currency) }), [
      { text: t('booking.keep'), style: 'cancel' },
      { text: t('booking.cancelConfirm'), style: 'destructive', onPress: () => void cancel() },
    ]);

  return (
    <View className="gap-3">
      <Text className="text-center text-sm text-muted">{t('booking.refundPreview', { amount: formatMoney(refund, b.currency) })}</Text>
      <Message tone="error" text={error} />
      <PillButton kind="secondary" label={t('booking.cancel')} onPress={confirm} busy={busy} />
    </View>
  );
}
