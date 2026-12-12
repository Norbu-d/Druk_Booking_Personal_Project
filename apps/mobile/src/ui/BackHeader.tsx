import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { COLOR } from './theme';

/** Round back button with an optional title, for stacked screens. */
export function BackHeader({ title }: { title?: string }) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-3 px-4 pt-4">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        onPress={() => router.back()}
        className="h-11 w-11 items-center justify-center rounded-pill border border-line bg-card"
      >
        <Ionicons name="chevron-back" size={22} color={COLOR.navy} />
      </Pressable>
      {title ? (
        <Text numberOfLines={1} className="flex-1 font-display-medium text-lg text-navy">
          {title}
        </Text>
      ) : null}
    </View>
  );
}
