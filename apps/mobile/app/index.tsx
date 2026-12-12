import { useQuery } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { API_URL, fetchHealth } from '../src/lib/api';
import { signOut } from '../src/lib/session';
import { useUser } from '../src/lib/useSession';
import { Heading, PillButton, Screen } from '../src/ui';

/** Signed-in home. Venues, movies and bookings replace this in the next Phase 5 steps. */
export default function Home() {
  const { t } = useTranslation();
  const user = useUser();
  const health = useQuery({ queryKey: ['health'], queryFn: ({ signal }) => fetchHealth(signal), enabled: !!user });
  if (!user) return <Redirect href="/sign-in" />;

  const status = health.isPending ? t('health.checking') : health.isSuccess ? t('health.online') : t('health.offline');
  const statusColor = health.isSuccess ? 'text-ok' : health.isError ? 'text-bad' : 'text-muted';

  return (
    <Screen>
      <View className="flex-1 justify-center gap-8 px-6">
        <Heading title={t('home.greeting', { name: user.fullName.split(' ')[0] })} subtitle={t('app.tagline')} />
        <View className="rounded-card border border-ink-line bg-ink-raised p-5">
          <Text className="text-xs text-muted">{t('health.label')}</Text>
          <Text className={`mt-1 text-lg ${statusColor}`}>{status}</Text>
          <Text className="mt-2 text-xs text-muted">{API_URL}</Text>
        </View>
        <PillButton kind="secondary" label={t('auth.signOut')} onPress={() => void signOut()} />
      </View>
    </Screen>
  );
}
