import { Ionicons } from '@expo/vector-icons';
import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Floating pill tab bar: icon-only tabs, the active one in a lighter circle (mobile visual direction). */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, icons, badges = {} }: TabBarProps & { icons: Record<string, IconName>; badges?: Record<string, number> }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" className="absolute inset-x-0 bottom-0 items-center" style={{ paddingBottom: Math.max(insets.bottom, 12) }}>
      <View className="flex-row gap-2 rounded-pill border border-ink-line bg-ink-raised p-2">
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const label = descriptors[route.key]?.options.title ?? route.name;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={badges[route.name] ? `${label}, ${badges[route.name]}` : label}
              accessibilityState={{ selected: focused }}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              className={`h-12 w-12 items-center justify-center rounded-pill ${focused ? 'bg-white' : ''}`}
            >
              <Ionicons name={icons[route.name] ?? 'ellipse'} size={22} color={focused ? '#0b0b09' : '#9a9a8f'} />
              {badges[route.name] ? <View className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-pill bg-accent" /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
