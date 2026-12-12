import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { dzongkhaIncomplete, type Language, setLanguage, SUPPORTED_LANGUAGES } from '../../src/i18n';
import { fetchHealth } from '../../src/lib/api';
import { signOut } from '../../src/lib/session';
import { useUser } from '../../src/lib/useSession';
import { Heading, PillButton, Screen } from '../../src/ui';

/** Each language named in its own script. */
const LANGUAGE_NAME: Record<Language, string> = { en: 'English', dz: 'རྫོང་ཁ' };

export default function Profile() {
  const { t, i18n } = useTranslation();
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
        <View className="gap-3">
          <Text className="text-xs text-muted">{t('profile.language')}</Text>
          <View accessibilityRole="radiogroup" className="flex-row gap-2">
            {SUPPORTED_LANGUAGES.map((l) => {
              const active = i18n.language === l;
              return (
                <Pressable
                  key={l}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  accessibilityLabel={LANGUAGE_NAME[l]}
                  onPress={() => void setLanguage(l)}
                  className={`rounded-pill px-4 py-2 ${active ? 'bg-accent' : 'border border-ink-line bg-ink-raised'}`}
                >
                  <Text className={`text-sm font-medium ${active ? 'text-ink' : 'text-muted-strong'}`}>{LANGUAGE_NAME[l]}</Text>
                </Pressable>
              );
            })}
          </View>
          {i18n.language === 'dz' && dzongkhaIncomplete ? <Text className="text-xs text-muted">{t('profile.dzongkhaPending')}</Text> : null}
        </View>
        <PillButton label={t('support.title')} onPress={() => router.push('/support')} />
        <PillButton kind="secondary" label={t('auth.signOut')} onPress={() => void signOut()} />
      </View>
    </Screen>
  );
}
