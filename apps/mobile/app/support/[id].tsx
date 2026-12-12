import { supportReplySchema } from '@druk/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { errorMessage } from '../../src/lib/errors';
import { getTicket, replyTicket } from '../../src/lib/support';
import { Field, Message, PillButton, Screen } from '../../src/ui';
import { BackHeader } from '../../src/ui/BackHeader';
import { TICKET_CHIP } from '../../src/ui/ticketChip';
import { COLOR } from '../../src/ui/theme';

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Thimphu' });

/** One support conversation; replies from support are marked as such (staff names stay private). */
export default function Ticket() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const ticket = useQuery({ queryKey: ['ticket', id], queryFn: () => getTicket(id), refetchInterval: 30_000 });
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const parsed = supportReplySchema.safeParse({ body: reply });
    if (!parsed.success) return;
    setBusy(true);
    setError(null);
    try {
      queryClient.setQueryData(['ticket', id], await replyTicket(id, parsed.data.body));
      setReply('');
      await queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };

  if (ticket.isPending)
    return (
      <Screen>
        <BackHeader />
        <ActivityIndicator color={COLOR.valley} className="flex-1" />
      </Screen>
    );
  if (ticket.isError)
    return (
      <Screen>
        <BackHeader />
        <View className="flex-1 justify-center gap-4 px-6">
          <Text className="text-center text-base text-muted-strong">{errorMessage(t, ticket.error)}</Text>
          <PillButton kind="secondary" label={t('common.retry')} onPress={() => void ticket.refetch()} />
        </View>
      </Screen>
    );
  const x = ticket.data;

  return (
    <Screen>
      <BackHeader title={x.subject} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ScrollView contentContainerClassName="gap-3 px-5 py-4" keyboardShouldPersistTaps="handled">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text className={`rounded-pill px-2 py-0.5 text-xs ${TICKET_CHIP[x.status]}`}>{t(`support.status.${x.status}`)}</Text>
            {x.bookingTitle ? <Text className="text-xs text-muted">{t('support.about', { title: x.bookingTitle })}</Text> : null}
          </View>
          <Bubble mine body={x.body} at={when(x.createdAt)} who={t('support.you')} />
          {x.messages.map((m) => (
            <Bubble key={m.id} mine={!m.fromSupport} body={m.body} at={when(m.createdAt)} who={m.fromSupport ? t('support.team') : t('support.you')} />
          ))}
          {x.status === 'CLOSED' ? (
            <Text className="py-4 text-center text-sm text-muted">{t('support.closed')}</Text>
          ) : (
            <View className="gap-3 pt-3">
              <Field
                label={t('support.reply')}
                value={reply}
                onChangeText={setReply}
                multiline
                maxLength={4000}
                textAlignVertical="top"
                style={{ minHeight: 80 }}
              />
              <Message tone="error" text={error} />
              <PillButton label={t('support.sendReply')} onPress={send} busy={busy} />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function Bubble({ mine, body, at, who }: { mine: boolean; body: string; at: string; who: string }) {
  return (
    <View className={`max-w-[88%] gap-1 rounded-card p-4 ${mine ? 'self-end bg-card' : 'self-start border border-haze bg-haze/20'}`}>
      <Text className="text-xs text-muted">
        {who} · {at}
      </Text>
      <Text className="text-base text-navy">{body}</Text>
    </View>
  );
}
