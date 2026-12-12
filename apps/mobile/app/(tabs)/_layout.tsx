import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, router, Tabs } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { unreadCount } from '../../src/lib/notifications';
import { listenForPush, registerForPush } from '../../src/lib/push';
import { useUser } from '../../src/lib/useSession';
import { FloatingTabBar, type IconName } from '../../src/ui/TabBar';
import { COLOR } from '../../src/ui/theme';

const ICONS: Record<string, IconName> = { index: 'home', bookings: 'ticket', notifications: 'notifications', profile: 'person' };

/** Signed-in area. Signed-out users go to sign in. */
export default function TabsLayout() {
  const { t } = useTranslation();
  const user = useUser();
  const queryClient = useQueryClient();
  const unread = useQuery({ queryKey: ['unread-count'], queryFn: unreadCount, enabled: !!user, refetchInterval: 60_000 });
  const userId = user?.id;

  // Signed in: register this device for pushes (asks permission once) and open the screen a tapped push points to.
  useEffect(() => {
    if (!userId) return;
    void registerForPush();
    return listenForPush(
      (target) => router.push(target),
      () => void Promise.all([queryClient.invalidateQueries({ queryKey: ['unread-count'] }), queryClient.invalidateQueries({ queryKey: ['notifications'] })]),
    );
  }, [userId, queryClient]);
  if (!user) return <Redirect href="/sign-in" />;
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: COLOR.mist } }}
      tabBar={(props) => <FloatingTabBar {...props} icons={ICONS} badges={{ notifications: unread.data ?? 0 }} />}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="bookings" options={{ title: t('tabs.bookings') }} />
      <Tabs.Screen name="notifications" options={{ title: t('tabs.notifications') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile') }} />
    </Tabs>
  );
}
