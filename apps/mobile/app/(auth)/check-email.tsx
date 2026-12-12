import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { errorMessage } from '../../src/lib/errors';
import { resendVerification } from '../../src/lib/session';
import { Heading, Message, PillButton, Screen, TextLink } from '../../src/ui';

/** After sign-up (or a sign-in before verifying): the link in the email finishes verification in the browser. */
export default function CheckEmail() {
  const { t } = useTranslation();
  const { email } = useLocalSearchParams<{ email?: string }>();
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const resend = async () => {
    if (!email) return;
    setBusy(true);
    try {
      await resendVerification(email);
      setMessage({ tone: 'ok', text: t('auth.resent') });
    } catch (e) {
      setMessage({ tone: 'error', text: errorMessage(t, e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View className="flex-1 justify-center gap-8 px-6">
        <Heading title={t('auth.checkEmailTitle')} subtitle={t('auth.checkEmailBody', { email: email ?? '' })} />
        <Message tone={message?.tone ?? 'ok'} text={message?.text ?? null} />
        <View className="gap-2">
          <PillButton label={t('auth.backToSignIn')} onPress={() => router.replace('/sign-in')} />
          {email ? <TextLink label={t('auth.resend')} onPress={busy ? () => undefined : resend} /> : null}
        </View>
      </View>
    </Screen>
  );
}
