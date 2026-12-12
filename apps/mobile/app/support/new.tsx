import { createSupportTicketSchema } from '@druk/shared';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { errorMessage } from '../../src/lib/errors';
import { createTicket } from '../../src/lib/support';
import { Field, Heading, Message, PillButton, Screen } from '../../src/ui';
import { BackHeader } from '../../src/ui/BackHeader';

/** A new support request; opened from a booking it is linked to that booking. */
export default function NewTicket() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { bookingId, title } = useLocalSearchParams<{ bookingId?: string; title?: string }>();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<{ subject?: string; body?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const parsed = createSupportTicketSchema.safeParse({ subject, body, ...(bookingId ? { bookingId } : {}) });
    if (!parsed.success) {
      const paths = new Set(parsed.error.issues.map((i) => i.path[0]));
      return setErrors({ subject: paths.has('subject') ? t('support.subjectError') : undefined, body: paths.has('body') ? t('support.bodyError') : undefined });
    }
    setErrors({});
    setBusy(true);
    setError(null);
    try {
      const ticket = await createTicket(parsed.data);
      await queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      router.replace({ pathname: '/support/[id]', params: { id: ticket.id } });
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <BackHeader />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ScrollView contentContainerClassName="gap-6 px-6 py-6" keyboardShouldPersistTaps="handled">
          <Heading title={t('support.new')} subtitle={t('support.newSubtitle')} />
          {title ? <Text className="text-sm text-valley-deep">{t('support.about', { title })}</Text> : null}
          <View className="gap-3">
            <Field label={t('support.subject')} value={subject} onChangeText={setSubject} maxLength={160} error={errors.subject} />
            <Field
              label={t('support.message')}
              value={body}
              onChangeText={setBody}
              multiline
              numberOfLines={6}
              maxLength={4000}
              textAlignVertical="top"
              style={{ minHeight: 120 }}
              error={errors.body}
            />
          </View>
          <Message tone="error" text={error} />
          <PillButton label={t('support.send')} onPress={submit} busy={busy} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
