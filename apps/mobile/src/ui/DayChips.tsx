import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text } from 'react-native';

/** Horizontal venue-local day picker; today and tomorrow get words, other days a short weekday and date. */
export function DayChips({ days, today, value, onChange }: { days: string[]; today: string; value: string; onChange: (d: string) => void }) {
  const { t } = useTranslation();
  const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const label = (d: string) =>
    d === today
      ? t('venue.today')
      : d === tomorrow
        ? t('venue.tomorrow')
        : new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-6" accessibilityRole="tablist">
      {days.map((d) => {
        const active = d === value;
        return (
          <Pressable
            key={d}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(d)}
            className={`rounded-pill px-4 py-2 ${active ? 'bg-navy' : 'border border-line bg-card'}`}
          >
            <Text className={`text-sm font-medium ${active ? 'text-white' : 'text-muted-strong'}`}>{label(d)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
