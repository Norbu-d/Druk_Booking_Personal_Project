import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { fetchHealth } from '../../src/lib/api';
import { signOut } from '../../src/lib/session';
import { useUser } from '../../src/lib/useSession';
import { Heading, PillButton, Screen } from '../../src/ui';

export default function Profile() {
  const { t } = useTranslation();
  const user = useUser();
  const health = useQuery({ queryKey: ['health'], queryFn: ({ signal }) => fetchHealth(signal) });
  if (!user) return null;

  return (
    <Screen>
      <View className="flex-1 gap-6 px-6 pt-10">
        <Heading title={user.fullName} subtitle={user.email} />
        <View className="gap-4 rounded-card border border-ink-line bg-ink-raised p-5">
          <View>
            <Text className="text-xs text-muted">{t('profile.phone')}</Text>
            <Text className="mt-1 text-lg text-white">{user.phone ?? t('profile.none')}</Text>
          </View>
          <View>
            <Text className="text-xs text-muted">{t('health.label')}</Text>
            <Text className={`mt-1 text-lg ${health.isSuccess ? 'text-ok' : health.isError ? 'text-bad' : 'text-muted'}`}>
              {health.isPending ? t('health.checking') : health.isSuccess ? t('health.online') : t('health.offline')}
            </Text>
          </View>
        </View>
        <PillButton label={t('support.title')} onPress={() => router.push('/support')} />
        <PillButton kind="secondary" label={t('auth.signOut')} onPress={() => void signOut()} />
      </View>
    </Screen>
  );
}
