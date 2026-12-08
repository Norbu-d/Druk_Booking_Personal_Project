import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_URL, fetchHealth } from '../src/lib/api';

/** Phase 1 home: proves the dev build, NativeWind, i18n and the API connection work. Real tabs arrive in Phase 5. */
export default function Home() {
  const { t } = useTranslation();
  const health = useQuery({ queryKey: ['health'], queryFn: ({ signal }) => fetchHealth(signal) });

  const status = health.isPending ? t('health.checking') : health.isSuccess ? t('health.online') : t('health.offline');
  const statusColor = health.isSuccess ? 'text-emerald-700' : health.isError ? 'text-red-700' : 'text-slate-500';

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <View className="flex-1 justify-center gap-6 px-6">
        <View>
          <Text className="text-3xl font-bold text-slate-900">{t('app.title')}</Text>
          <Text className="mt-1 text-base text-slate-600">{t('app.tagline')}</Text>
        </View>
        <View className="rounded-lg border border-slate-200 bg-white p-4">
          <Text className="text-sm text-slate-500">{t('health.label')}</Text>
          <Text accessibilityRole="text" className={`mt-1 text-lg ${statusColor}`}>
            {status}
          </Text>
          <Text className="mt-2 text-xs text-slate-400">{API_URL}</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}
