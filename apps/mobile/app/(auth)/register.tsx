import { registerSchema } from '@druk/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { errorMessage } from '../../src/lib/errors';
import { register } from '../../src/lib/session';
import { Field, Heading, Message, PillButton, Screen, TextLink } from '../../src/ui';

type FieldName = 'fullName' | 'email' | 'phone' | 'password';

export default function Register() {
  const { t } = useTranslation();
  const [form, setForm] = useState<Record<FieldName, string>>({ fullName: '', email: '', phone: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: FieldName) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    const parsed = registerSchema.safeParse({ ...form, phone: form.phone.trim() || undefined });
    if (!parsed.success) {
      const errs: Partial<Record<FieldName, string>> = {};
      for (const issue of parsed.error.issues) errs[issue.path[0] as FieldName] ??= t(`auth.fieldError.${String(issue.path[0])}`);
      return setFieldErrors(errs);
    }
    setFieldErrors({});
    setBusy(true);
    setError(null);
    try {
      await register(parsed.data);
      router.replace({ pathname: '/check-email', params: { email: parsed.data.email } });
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ScrollView contentContainerClassName="flex-grow justify-center gap-8 px-6 py-10" keyboardShouldPersistTaps="handled">
          <Heading title={t('auth.registerTitle')} subtitle={t('auth.registerSubtitle')} />
          <View className="gap-3">
            <Field label={t('auth.fullName')} value={form.fullName} onChangeText={set('fullName')} autoComplete="name" error={fieldErrors.fullName} />
            <Field label={t('auth.email')} value={form.email} onChangeText={set('email')} autoCapitalize="none" autoComplete="email" keyboardType="email-address" error={fieldErrors.email} />
            <Field label={t('auth.phoneOptional')} value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="+975 17 123 456" error={fieldErrors.phone} />
            <Field label={t('auth.password')} value={form.password} onChangeText={set('password')} secureTextEntry autoComplete="new-password" error={fieldErrors.password} />
          </View>
          <Message tone="error" text={error} />
          <View className="gap-2">
            <PillButton label={t('auth.createAccount')} onPress={submit} busy={busy} />
            <TextLink label={t('auth.haveAccount')} onPress={() => router.replace('/sign-in')} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
