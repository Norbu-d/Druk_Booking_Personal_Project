import { formatMoney, type Schedule, zonedTime } from '@druk/shared';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

/** Courts by name, each with its slots' start times in order. */
export function groupSlots(slots: Schedule[]): { court: string; slots: Schedule[] }[] {
  const courts = new Map<string, Schedule[]>();
  for (const s of [...slots].sort((a, b) => a.startTime.localeCompare(b.startTime))) courts.set(s.resourceName, [...(courts.get(s.resourceName) ?? []), s]);
  return [...courts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([court, list]) => ({ court, slots: list }));
}

/** Futsal and other courts: a compact grid of start times per court; taken slots stay visible but cannot be picked. */
export function SlotGrid({ slots, timeZone }: { slots: Schedule[]; timeZone: string }) {
  const { t } = useTranslation();
  return (
    <View className="gap-6">
      {groupSlots(slots).map(({ court, slots: list }) => {
        const prices = new Set(list.map((s) => s.price));
        return (
          <View key={court} className="gap-3">
            <View className="flex-row items-baseline justify-between">
              <Text className="text-base font-semibold text-white">{court}</Text>
              {prices.size === 1 ? <Text className="text-sm text-muted">{formatMoney(list[0]!.price, list[0]!.currency)}</Text> : null}
            </View>
            <View className="flex-row flex-wrap gap-2">
              {list.map((s) => {
                const taken = s.availableCount === 0;
                const start = zonedTime(s.startTime, timeZone);
                return (
                  <Pressable
                    key={s.id}
                    disabled={taken}
                    onPress={() =>
                      router.push({
                        pathname: '/schedule/[id]',
                        params: { id: s.id, tz: timeZone },
                      })
                    }
                    accessibilityRole="button"
                    accessibilityState={{ disabled: taken }}
                    accessibilityLabel={`${court} ${start} ${t('venue.until', { time: zonedTime(s.endTime, timeZone) })}, ${formatMoney(s.price, s.currency)}, ${taken ? t('slots.taken') : t('slots.free')}`}
                    className={`min-w-[76px] items-center rounded-pill px-3 py-2 ${taken ? 'border border-ink-line bg-ink' : 'border border-ok/40 bg-ok/15'}`}
                  >
                    <Text className={`text-base ${taken ? 'text-muted line-through' : 'text-white'}`}>{start}</Text>
                    {prices.size > 1 ? <Text className="text-xs text-muted">{formatMoney(s.price, s.currency)}</Text> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}
      <Text className="text-xs text-muted">{t('slots.hint')}</Text>
    </View>
  );
}
