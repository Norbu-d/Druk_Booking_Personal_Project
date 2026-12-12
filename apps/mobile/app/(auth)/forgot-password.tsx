import { emailOnlySchema } from '@druk/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { errorMessage } from '../../src/lib/errors';
import { forgotPassword } from '../../src/lib/session';
import { Field, Heading, Message, PillButton, Screen, TextLink } from '../../src/ui';

export default function ForgotPassword() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const parsed = emailOnlySchema.safeParse({ email });
    if (!parsed.success) return setMessage({ tone: 'error', text: t('auth.fieldError.email') });
    setBusy(true);
    try {
      await forgotPassword(parsed.data.email);
      // Same answer whether or not the address has an account.
      setMessage({ tone: 'ok', text: t('auth.resetSent') });
    } catch (e) {
      setMessage({ tone: 'error', text: errorMessage(t, e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View className="flex-1 justify-center gap-8 px-6">
        <Heading title={t('auth.forgotTitle')} subtitle={t('auth.forgotSubtitle')} />
        <Field label={t('auth.email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
        <Message tone={message?.tone ?? 'ok'} text={message?.text ?? null} />
        <View className="gap-2">
          <PillButton label={t('auth.sendResetLink')} onPress={submit} busy={busy} />
          <TextLink label={t('auth.backToSignIn')} onPress={() => router.replace('/sign-in')} />
        </View>
      </View>
    </Screen>
  );
}
