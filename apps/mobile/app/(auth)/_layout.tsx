import { Redirect, Stack } from 'expo-router';
import { useUser } from '../../src/lib/useSession';

/** Signed-in users never see the auth screens. */
export default function AuthLayout() {
  if (useUser()) return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#0b0b09' } }} />;
}
