import type { VenueType } from '@druk/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { listNowShowing } from '../../src/lib/movies';
import { useUser } from '../../src/lib/useSession';
import { listVenues } from '../../src/lib/venues';
import { BrandPill, Heading, Screen } from '../../src/ui';
import { SkyHeader } from '../../src/ui/SkyHeader';
import { RetryState, StaleBanner } from '../../src/ui/LoadState';
import { NowShowing } from '../../src/ui/NowShowing';
import { VenueCard } from '../../src/ui/VenueCard';
import { COLOR, PHOTO } from '../../src/ui/theme';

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
    <View>
      <SkyHeader photo={PHOTO.taktsang} tall>
        <View className="gap-10">
          <BrandPill />
          <Heading title={t('home.greeting', { name: user?.fullName.split(' ')[0] ?? '' })} subtitle={t('home.subtitle')} onPhoto />
        </View>
      </SkyHeader>
      <View className="-mt-10 gap-6 rounded-t-sheet bg-mist px-5 pb-4 pt-6">
        {items.length > 0 && venues.isError ? <StaleBanner error={venues.error} onRetry={() => void venues.refetch()} /> : null}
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
                className={`rounded-pill px-4 py-2 ${active ? 'bg-navy' : 'border border-line bg-card'}`}
              >
                <Text className={`text-sm font-medium ${active ? 'text-white' : 'text-muted-strong'}`}>
                  {f === 'ALL' ? t('home.all') : t(`venueType.${f}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );

  return (
    <Screen bleed>
      <FlatList
        data={items}
        keyExtractor={(v) => v.id}
        numColumns={2}
        columnWrapperClassName="gap-3 px-5"
        contentContainerClassName="gap-3 pb-32"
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
            tintColor={COLOR.valley}
            refreshing={venues.isRefetching && !venues.isFetchingNextPage}
            onRefresh={() => {
              void venues.refetch();
              void films.refetch();
            }}
          />
        }
        ListEmptyComponent={
          venues.isPending ? (
            <ActivityIndicator color={COLOR.valley} className="py-10" />
          ) : venues.isError ? (
            <RetryState error={venues.error} retrying={venues.isFetching} onRetry={() => void venues.refetch()} />
          ) : (
            <Text className="px-5 py-10 text-center text-base text-muted">{t('home.empty')}</Text>
          )
        }
        ListFooterComponent={venues.isFetchingNextPage ? <ActivityIndicator color={COLOR.valley} className="py-4" /> : undefined}
      />
    </Screen>
  );
}
