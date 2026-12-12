import { formatRuntime, type NowShowing as Film, zonedTime, zonedToday } from '@druk/shared';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Poster } from './Poster';

/** Next showtime in venue time: just the time today, else a short weekday too. */
function nextShowLabel(f: Film): string {
  const time = zonedTime(f.nextShow, f.venueTimezone);
  const date = zonedToday(f.venueTimezone, new Date(f.nextShow));
  if (date === zonedToday(f.venueTimezone)) return time;
  return `${new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })} ${time}`;
}

/** Horizontal poster row of films with showtimes ahead; hidden when there are none. */
export function NowShowing({ films }: { films: Film[] }) {
  const { t } = useTranslation();
  if (films.length === 0) return null;
  return (
    <View className="gap-3">
      <Text className="text-xs uppercase tracking-widest text-muted">{t('home.nowShowing')}</Text>
      <FlatList
        horizontal
        data={films}
        keyExtractor={(f) => f.id}
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-3"
        renderItem={({ item: f }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${f.title}, ${f.venueName}, ${formatRuntime(f.runtimeMinutes)}`}
            onPress={() => router.push({ pathname: '/movie/[id]', params: { id: f.id } })}
            className="w-32 gap-2"
          >
            <Poster url={f.posterUrl} size="md" />
            <Text numberOfLines={2} className="text-sm font-semibold text-white">
              {f.title}
            </Text>
            <Text numberOfLines={1} className="text-xs text-muted">
              {f.venueName} · {nextShowLabel(f)}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}
