import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { errorMessage } from '../../src/lib/errors';
import { listMyTickets } from '../../src/lib/support';
import { Heading, PillButton, Screen } from '../../src/ui';
import { BackHeader } from '../../src/ui/BackHeader';
import { TICKET_CHIP } from '../../src/ui/ticketChip';
import { COLOR } from '../../src/ui/theme';

/** The customer's support requests, newest first. */
export default function Help() {
  const { t } = useTranslation();
  const tickets = useInfiniteQuery({
    queryKey: ['my-tickets'],
    queryFn: ({ pageParam }) => listMyTickets(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = tickets.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Screen>
      <BackHeader />
      <FlatList
        data={items}
        keyExtractor={(x) => x.id}
        contentContainerClassName="gap-3 px-5 pt-4 pb-16"
        ListHeaderComponent={
          <View className="gap-5 pb-3">
            <Heading title={t('support.title')} subtitle={t('support.subtitle')} />
            <PillButton label={t('support.new')} onPress={() => router.push('/support/new')} />
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/support/[id]', params: { id: item.id } })}
            className="gap-1 rounded-card border border-line bg-card p-4"
          >
            <View className="flex-row items-center justify-between gap-2">
              <Text numberOfLines={1} className="flex-1 text-base font-semibold text-navy">
                {item.subject}
              </Text>
              <Text className={`rounded-pill px-2 py-0.5 text-xs ${TICKET_CHIP[item.status]}`}>{t(`support.status.${item.status}`)}</Text>
            </View>
            {item.bookingTitle ? <Text className="text-xs text-muted">{t('support.about', { title: item.bookingTitle })}</Text> : null}
          </Pressable>
        )}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (tickets.hasNextPage && !tickets.isFetchingNextPage) void tickets.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl tintColor={COLOR.valley} refreshing={tickets.isRefetching && !tickets.isFetchingNextPage} onRefresh={() => void tickets.refetch()} />
        }
        ListEmptyComponent={
          tickets.isPending ? (
            <ActivityIndicator color={COLOR.valley} className="py-10" />
          ) : tickets.isError ? (
            <View className="gap-4 py-10">
              <Text className="text-center text-base text-muted-strong">{errorMessage(t, tickets.error)}</Text>
              <PillButton kind="secondary" label={t('common.retry')} onPress={() => void tickets.refetch()} />
            </View>
          ) : (
            <Text className="py-6 text-center text-base text-muted">{t('support.none')}</Text>
          )
        }
      />
    </Screen>
  );
}
