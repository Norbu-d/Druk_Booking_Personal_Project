import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Heading, Screen } from '../../src/ui';

/** Placeholder until the notifications list is built (next Phase 5 steps). */
export default function Notifications() {
  const { t } = useTranslation();
  return (
    <Screen>
      <View className="flex-1 gap-6 px-6 pt-10">
        <Heading title={t('tabs.notifications')} subtitle={t('notifications.empty')} />
      </View>
    </Screen>
  );
}
