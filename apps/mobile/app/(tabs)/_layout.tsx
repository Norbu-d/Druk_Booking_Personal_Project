import { useQuery } from '@tanstack/react-query';
import { Redirect, Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { unreadCount } from '../../src/lib/notifications';
import { useUser } from '../../src/lib/useSession';
import { FloatingTabBar, type IconName } from '../../src/ui/TabBar';

const ICONS: Record<string, IconName> = { index: 'home', bookings: 'ticket', notifications: 'notifications', profile: 'person' };

/** Signed-in area. Signed-out users go to sign in. */
export default function TabsLayout() {
  const { t } = useTranslation();
  const user = useUser();
  const unread = useQuery({ queryKey: ['unread-count'], queryFn: unreadCount, enabled: !!user, refetchInterval: 60_000 });
  if (!user) return <Redirect href="/sign-in" />;
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: '#0b0b09' } }}
      tabBar={(props) => <FloatingTabBar {...props} icons={ICONS} badges={{ notifications: unread.data ?? 0 }} />}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="bookings" options={{ title: t('tabs.bookings') }} />
      <Tabs.Screen name="notifications" options={{ title: t('tabs.notifications') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile') }} />
    </Tabs>
  );
}
