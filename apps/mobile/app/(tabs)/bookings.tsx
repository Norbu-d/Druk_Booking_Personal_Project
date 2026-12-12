import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Heading, Screen } from '../../src/ui';

/** Placeholder until the bookings list is built (next Phase 5 steps). */
export default function Bookings() {
  const { t } = useTranslation();
  return (
    <Screen>
      <View className="flex-1 gap-6 px-6 pt-10">
        <Heading title={t('tabs.bookings')} subtitle={t('bookings.empty')} />
      </View>
    </Screen>
  );
}
