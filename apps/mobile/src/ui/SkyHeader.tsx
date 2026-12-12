import { useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { setStatusBarStyle } from 'expo-status-bar';
import { type ReactNode, useCallback } from 'react';
import { ImageBackground, type ImageSourcePropType, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Blue-tinted photo band at the top of a page (the web's sky hero). Status bar turns light while it is on screen. */
export function SkyHeader({ photo, children, tall }: { photo: ImageSourcePropType; children?: ReactNode; tall?: boolean }) {
  const insets = useSafeAreaInsets();
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );
  return (
    <ImageBackground
      source={photo}
      resizeMode="cover"
      accessibilityIgnoresInvertColors
      className="overflow-hidden"
      style={{ paddingTop: insets.top + 16 }}
      imageStyle={{ width: '100%', height: '100%' }}
    >
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(14,39,66,0.72)', 'rgba(42,84,135,0.5)', 'rgba(61,110,166,0.3)']}
        locations={[0, 0.6, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View className={`px-6 ${tall ? 'pb-24' : 'pb-16'}`}>{children}</View>
    </ImageBackground>
  );
}
