import type { VenueType } from '@druk/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { errorMessage } from '../../src/lib/errors';
import { listNowShowing } from '../../src/lib/movies';
import { useUser } from '../../src/lib/useSession';
import { listVenues } from '../../src/lib/venues';
import { Heading, PillButton, Screen } from '../../src/ui';
import { NowShowing } from '../../src/ui/NowShowing';
import { VenueCard } from '../../src/ui/VenueCard';

/** Launch verticals first; more types join the filter as venues of that kind go live. */
const FILTERS: (VenueType | 'ALL')[] = ['ALL', 'CINEMA', 'FUTSAL'];

export default function Home() {
  const { t } = useTranslation();
  const user = useUser();
  const [filter, setFilter] = useState<VenueType | 'ALL'>('ALL');
  const venues = useInfiniteQuery({
    queryKey: ['venues', filter],
    queryFn: ({ pageParam }) => listVenues(filter === 'ALL' ? undefined : filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const films = useQuery({ queryKey: ['now-showing'], queryFn: listNowShowing });
  const items = venues.data?.pages.flatMap((p) => p.items) ?? [];
  const showFilms = filter === 'ALL' || filter === 'CINEMA';

  const header = (
    <View className="gap-6 pb-4">
      <Heading title={t('home.greeting', { name: user?.fullName.split(' ')[0] ?? '' })} subtitle={t('home.subtitle')} />
      {showFilms && films.data ? <NowShowing films={films.data} /> : null}
      <View accessibilityRole="tablist" className="flex-row gap-2">
        {FILTERS.map((f) => {
          const active = f === filter;
          return (
            <Pressable
              key={f}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setFilter(f)}
              className={`rounded-pill px-4 py-2 ${active ? 'bg-accent' : 'border border-ink-line bg-ink-raised'}`}
            >
              <Text className={`text-sm font-medium ${active ? 'text-ink' : 'text-muted-strong'}`}>{f === 'ALL' ? t('home.all') : t(`venueType.${f}`)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <Screen>
      <FlatList
        data={items}
        keyExtractor={(v) => v.id}
        numColumns={2}
        columnWrapperClassName="gap-3"
        contentContainerClassName="gap-3 px-5 pt-6 pb-32"
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <Pressable className="flex-1" onPress={() => router.push({ pathname: '/venue/[id]', params: { id: item.id } })}>
            <VenueCard venue={item} />
          </Pressable>
        )}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (venues.hasNextPage && !venues.isFetchingNextPage) void venues.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl
            tintColor="#f5b82e"
            refreshing={venues.isRefetching && !venues.isFetchingNextPage}
            onRefresh={() => {
              void venues.refetch();
              void films.refetch();
            }}
          />
        }
        ListEmptyComponent={
          venues.isPending ? (
            <ActivityIndicator color="#f5b82e" className="py-10" />
          ) : venues.isError ? (
            <View className="gap-4 py-10">
              <Text className="text-center text-base text-muted-strong">{errorMessage(t, venues.error)}</Text>
              <PillButton kind="secondary" label={t('common.retry')} onPress={() => void venues.refetch()} />
            </View>
          ) : (
            <Text className="py-10 text-center text-base text-muted">{t('home.empty')}</Text>
          )
        }
        ListFooterComponent={venues.isFetchingNextPage ? <ActivityIndicator color="#f5b82e" className="py-4" /> : undefined}
      />
    </Screen>
  );
}
