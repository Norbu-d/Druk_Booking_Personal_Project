import { loginSchema } from '@druk/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { errorMessage } from '../../src/lib/errors';
import { ApiError, signIn } from '../../src/lib/session';
import { Field, Heading, Message, PillButton, Screen, TextLink } from '../../src/ui';

export default function SignIn() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) return setError(t('auth.invalidLogin'));
    setBusy(true);
    setError(null);
    try {
      await signIn(parsed.data);
      router.replace('/');
    } catch (e) {
      if (e instanceof ApiError && e.errorCode === 'EMAIL_NOT_VERIFIED') {
        router.push({ pathname: '/check-email', params: { email: parsed.data.email } });
      } else setError(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ScrollView contentContainerClassName="flex-grow justify-center gap-8 px-6 py-10" keyboardShouldPersistTaps="handled">
          <Heading title={t('auth.signInTitle')} subtitle={t('app.tagline')} />
          <View className="gap-3">
            <Field label={t('auth.email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
            <Field label={t('auth.password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={submit} />
          </View>
          <Message tone="error" text={error} />
          <View className="gap-2">
            <PillButton label={t('auth.signIn')} onPress={submit} busy={busy} />
            <TextLink label={t('auth.forgotPassword')} onPress={() => router.push('/forgot-password')} />
            <TextLink label={t('auth.noAccount')} onPress={() => router.push('/register')} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
