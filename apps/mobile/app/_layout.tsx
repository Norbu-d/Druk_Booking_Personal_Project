import '../global.css';
import { restoreLanguage } from '../src/i18n';
import { Unbounded_300Light, Unbounded_500Medium, useFonts } from '@expo-google-fonts/unbounded';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createOfflinePersister, OFFLINE_BUSTER, OFFLINE_MAX_AGE_MS, shouldKeepOffline, shouldRetry } from '../src/lib/offlineCache';
import { configurePush } from '../src/lib/push';
import { getUser, restoreSession, subscribe } from '../src/lib/session';
import { COLOR } from '../src/ui/theme';

// Coming back to the app counts as focus: stale screens refresh themselves.
focusManager.setEventListener((onFocus) => {
  const sub = AppState.addEventListener('change', (s) => onFocus(s === 'active'));
  return () => sub.remove();
});

const persister = createOfflinePersister();
configurePush();

/** Keeps public answers on the device (see offlineCache) when this build has storage; else a plain provider. */
function QueryProvider({ client, children }: { client: QueryClient; children: ReactNode }) {
  if (!persister) return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{
        persister,
        maxAge: OFFLINE_MAX_AGE_MS,
        buster: OFFLINE_BUSTER,
        dehydrateOptions: { shouldDehydrateQuery: shouldKeepOffline },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: shouldRetry,
            retryDelay: (n) => Math.min(1000 * 2 ** n, 8000),
            gcTime: OFFLINE_MAX_AGE_MS,
          },
        },
      }),
  );
  const [restored, setRestored] = useState(false);
  // Display face for titles; if it fails to load, text falls back to the system font rather than blocking the app.
  const [fontsLoaded, fontError] = useFonts({ Unbounded_300Light, Unbounded_500Medium });
  const ready = restored && (fontsLoaded || !!fontError);

  useEffect(() => {
    void Promise.all([restoreSession(), restoreLanguage()]).finally(() => setRestored(true));
  }, []);

  // Signed out (or the session was revoked): drop every cached answer so the next account never sees them.
  useEffect(() => subscribe(() => !getUser() && queryClient.clear()), [queryClient]);

  return (
    <SafeAreaProvider>
      <QueryProvider client={queryClient}>
        {ready ? (
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: COLOR.mist },
            }}
          />
        ) : (
          <View className="flex-1 items-center justify-center bg-mist">
            <ActivityIndicator color={COLOR.valley} />
          </View>
        )}
        <StatusBar style="dark" />
      </QueryProvider>
    </SafeAreaProvider>
  );
}
