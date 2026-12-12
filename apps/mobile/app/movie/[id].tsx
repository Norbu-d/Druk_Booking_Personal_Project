import { Ionicons } from '@expo/vector-icons';
import { formatRuntime, type MovieDetail, zonedToday } from '@druk/shared';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { getMovie, showsByDay } from '../../src/lib/movies';
import { Screen } from '../../src/ui';
import { BackHeader } from '../../src/ui/BackHeader';
import { DayChips } from '../../src/ui/DayChips';
import { Poster } from '../../src/ui/Poster';
import { ShowtimeRow } from '../../src/ui/ShowtimeRow';
import { RetryState, StaleBanner } from '../../src/ui/LoadState';

/** A film: poster, facts, synopsis and its showtimes by day (next two weeks). */
export default function MovieScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const movie = useQuery({
    queryKey: ['movie', id],
    queryFn: () => getMovie(id),
  });

  return (
    <Screen>
      <BackHeader />
      {movie.data ? (
        <>
          {movie.isError ? <StaleBanner error={movie.error} onRetry={() => void movie.refetch()} /> : null}
          <MovieBody movie={movie.data} refreshing={movie.isRefetching} onRefresh={() => void movie.refetch()} />
        </>
      ) : movie.isError ? (
        <View className="flex-1 justify-center">
          <RetryState error={movie.error} retrying={movie.isFetching} onRetry={() => void movie.refetch()} />
        </View>
      ) : (
        <ActivityIndicator color="#f5b82e" className="flex-1" />
      )}
    </Screen>
  );
}

function MovieBody({ movie, refreshing, onRefresh }: { movie: MovieDetail; refreshing: boolean; onRefresh: () => void }) {
  const { t } = useTranslation();
  const days = showsByDay(movie.schedules, movie.venueTimezone);
  const [picked, setPicked] = useState<string | null>(null);
  const day = days.find((d) => d.date === picked) ?? days[0];
  const facts = [formatRuntime(movie.runtimeMinutes), movie.rating, movie.language].filter(Boolean).join(' · ');

  return (
    <ScrollView
      contentContainerClassName="gap-6 pb-16 pt-4"
      refreshControl={<RefreshControl tintColor="#f5b82e" refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View className="flex-row gap-5 px-6">
        <Poster url={movie.posterUrl} size="md" />
        <View className="flex-1 justify-end gap-2">
          <Text accessibilityRole="header" className="text-3xl font-light text-white">
            {movie.title}
          </Text>
          <Text className="text-sm text-muted-strong">{facts}</Text>
          <Pressable
            accessibilityRole="link"
            onPress={() =>
              router.push({
                pathname: '/venue/[id]',
                params: { id: movie.venueId },
              })
            }
            className="flex-row items-center gap-1 pt-1"
          >
            <Ionicons name="location-outline" size={16} color="#f5b82e" />
            <Text className="text-sm text-accent">
              {movie.venueName}, {movie.venueCity}
            </Text>
          </Pressable>
        </View>
      </View>

      {movie.synopsis ? <Text className="px-6 text-base leading-6 text-muted-strong">{movie.synopsis}</Text> : null}

      <Text className="px-6 text-xs uppercase tracking-widest text-muted">{t('movie.showtimes')}</Text>
      {day ? (
        <>
          <DayChips days={days.map((d) => d.date)} today={zonedToday(movie.venueTimezone)} value={day.date} onChange={setPicked} />
          <View className="gap-3 px-6">
            {day.shows.map((s) => (
              <ShowtimeRow key={s.id} schedule={s} timeZone={movie.venueTimezone} showTitle={false} />
            ))}
          </View>
        </>
      ) : (
        <Text className="px-6 py-6 text-center text-base text-muted">{t('movie.noShows')}</Text>
      )}
    </ScrollView>
  );
}
