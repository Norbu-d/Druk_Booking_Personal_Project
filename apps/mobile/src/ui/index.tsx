import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, type TextInputProps, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** Dark screen with the warm glow at the top (mobile visual direction). */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView className="flex-1 bg-ink">
      <View pointerEvents="none" className="absolute -top-48 left-[-20%] h-96 w-[140%] rounded-pill bg-glow opacity-60" />
      {children}
    </SafeAreaView>
  );
}

export function Heading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View className="gap-2">
      <Text accessibilityRole="header" className="text-4xl font-light text-white">
        {title}
      </Text>
      {subtitle ? <Text className="text-base text-muted">{subtitle}</Text> : null}
    </View>
  );
}

/** Dark rounded field with a small label above the value. */
export function Field({ label, error, ...input }: TextInputProps & { label: string; error?: string | null }) {
  return (
    <View className={`rounded-card border px-5 py-3 ${error ? 'border-bad' : 'border-ink-line'} bg-ink-raised`}>
      <Text className="text-xs text-muted">{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor="#6b6b62" className="py-1 text-lg text-white" {...input} />
      {error ? <Text className="text-xs text-bad">{error}</Text> : null}
    </View>
  );
}

/** Amber pill for the main action; white pill for a secondary one. */
export function PillButton({ label, onPress, busy, kind = 'primary' }: { label: string; onPress: () => void; busy?: boolean; kind?: 'primary' | 'secondary' }) {
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: !!busy, disabled: !!busy }}
      disabled={busy}
      onPress={onPress}
      className={`flex-row items-center justify-center gap-2 rounded-pill px-6 py-4 ${primary ? 'bg-accent' : 'bg-white'} ${busy ? 'opacity-60' : ''}`}
    >
      {busy ? <ActivityIndicator color="#0b0b09" /> : null}
      <Text className="text-base font-semibold text-ink">{label}</Text>
      {primary && !busy ? <Text className="text-base font-semibold text-ink">→</Text> : null}
    </Pressable>
  );
}

export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={onPress} className="py-2">
      <Text className="text-center text-base text-accent">{label}</Text>
    </Pressable>
  );
}

/** Calm inline message: errors in red, confirmations in green. */
export function Message({ tone, text }: { tone: 'error' | 'ok'; text: string | null }) {
  if (!text) return null;
  return (
    <Text accessibilityLiveRegion="polite" className={`text-center text-sm ${tone === 'error' ? 'text-bad' : 'text-ok'}`}>
      {text}
    </Text>
  );
}
