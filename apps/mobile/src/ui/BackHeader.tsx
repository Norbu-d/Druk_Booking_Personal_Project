import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

/** Round back button with an optional title, for stacked screens. */
export function BackHeader({ title }: { title?: string }) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-3 px-4 pt-4">
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => router.back()} className="h-11 w-11 items-center justify-center rounded-pill bg-ink-raised">
        <Ionicons name="chevron-back" size={22} color="#ffffff" />
      </Pressable>
      {title ? (
        <Text numberOfLines={1} className="flex-1 text-lg font-semibold text-white">
          {title}
        </Text>
      ) : null}
    </View>
  );
}
