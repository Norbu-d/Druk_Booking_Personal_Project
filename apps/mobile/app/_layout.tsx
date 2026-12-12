import '../global.css';
import '../src/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getUser, restoreSession, subscribe } from '../src/lib/session';

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void restoreSession().finally(() => setReady(true));
  }, []);

  // Signed out (or the session was revoked): drop every cached answer so the next account never sees them.
  useEffect(() => subscribe(() => !getUser() && queryClient.clear()), [queryClient]);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        {ready ? (
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#0b0b09' } }} />
        ) : (
          <View className="flex-1 items-center justify-center bg-ink">
            <ActivityIndicator color="#f5b82e" />
          </View>
        )}
        <StatusBar style="light" />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
