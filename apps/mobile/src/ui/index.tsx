import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, type TextInputProps, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SkyHeader } from './SkyHeader';
import { COLOR, PHOTO } from './theme';

/** Mist page. `bleed` lets a SkyHeader run up under the status bar. */
export function Screen({ children, bleed }: { children: ReactNode; bleed?: boolean }) {
  return (
    <SafeAreaView edges={bleed ? ['left', 'right', 'bottom'] : undefined} className="flex-1 bg-mist">
      {children}
    </SafeAreaView>
  );
}

/** Wide display title (Unbounded light) with an optional line below; `onPhoto` for white text over a SkyHeader. */
export function Heading({ title, subtitle, onPhoto }: { title: string; subtitle?: string; onPhoto?: boolean }) {
  return (
    <View className="gap-2">
      <Text accessibilityRole="header" className={`font-display text-3xl leading-[38px] ${onPhoto ? 'text-white' : 'text-navy'}`}>
        {title}
      </Text>
      {subtitle ? <Text className={`text-base ${onPhoto ? 'text-white/85' : 'text-muted'}`}>{subtitle}</Text> : null}
    </View>
  );
}

/** Small section title inside a page. */
export function SectionTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="font-display-medium text-base text-navy">
      {children}
    </Text>
  );
}

/** White rounded field with a small label above the value. */
export function Field({ label, error, ...input }: TextInputProps & { label: string; error?: string | null }) {
  return (
    <View className={`rounded-2xl border bg-card px-5 py-3 ${error ? 'border-bad' : 'border-line'}`}>
      <Text className="text-xs text-muted">{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={COLOR.placeholder} className="py-1 text-lg text-navy" {...input} />
      {error ? <Text className="text-xs text-bad">{error}</Text> : null}
    </View>
  );
}

/** Navy pill for the main action; white outlined pill for a secondary one. */
export function PillButton({ label, onPress, busy, kind = 'primary' }: { label: string; onPress: () => void; busy?: boolean; kind?: 'primary' | 'secondary' }) {
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: !!busy, disabled: !!busy }}
      disabled={busy}
      onPress={onPress}
      className={`flex-row items-center justify-center gap-2 rounded-pill px-6 py-4 active:opacity-80 ${primary ? 'bg-navy' : 'border border-line bg-card'} ${busy ? 'opacity-60' : ''}`}
    >
      {busy ? <ActivityIndicator color={primary ? COLOR.white : COLOR.navy} /> : null}
      <Text className={`text-base font-semibold ${primary ? 'text-white' : 'text-navy'}`}>{label}</Text>
    </Pressable>
  );
}

export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={onPress} className="py-2">
      <Text className="text-center text-base font-medium text-valley-deep">{label}</Text>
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

/** The app's name in a frosted pill, for photo headers. */
export function BrandPill() {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-2 self-start rounded-pill border border-white/40 bg-white/20 px-4 py-2">
      <View className="h-2 w-2 rounded-pill bg-saffron" />
      <Text className="text-sm font-semibold text-white">{t('app.title')}</Text>
    </View>
  );
}

/** Sign-in family of screens: a photo band with the title, then the form on a white card. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <Screen bleed>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ScrollView contentContainerClassName="flex-grow pb-10" keyboardShouldPersistTaps="handled">
          <SkyHeader photo={PHOTO.dordenma}>
            <View className="gap-10">
              <BrandPill />
              <Heading title={title} subtitle={subtitle} onPhoto />
            </View>
          </SkyHeader>
          <View className="-mt-8 mx-4 gap-5 rounded-sheet border border-line bg-card p-5">{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
