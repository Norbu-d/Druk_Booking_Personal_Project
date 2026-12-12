import type { Notification } from '@druk/shared';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { errorMessage } from '../../src/lib/errors';
import { listNotifications, markRead, notificationTarget } from '../../src/lib/notifications';
import { Heading, PillButton, Screen } from '../../src/ui';
import { COLOR } from '../../src/ui/theme';

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Thimphu' });

export default function Notifications() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const list = useInfiniteQuery({
    queryKey: ['notifications'],
    queryFn: ({ pageParam }) => listNotifications(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const read = useMutation({
    mutationFn: markRead,
    onSuccess: () =>
      Promise.all([queryClient.invalidateQueries({ queryKey: ['notifications'] }), queryClient.invalidateQueries({ queryKey: ['unread-count'] })]),
  });

  const open = (n: Notification) => {
    if (!n.isRead) read.mutate({ ids: [n.id] });
    const target = notificationTarget(n.data);
    if (target) router.push(target);
  };

  return (
    <Screen>
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        contentContainerClassName="gap-3 px-5 pt-6 pb-32"
        ListHeaderComponent={
          <View className="flex-row items-end justify-between pb-3">
            <Heading title={t('tabs.notifications')} />
            {items.some((n) => !n.isRead) ? (
              <Pressable accessibilityRole="button" onPress={() => read.mutate({ all: true })} className="pb-2">
                <Text className="text-sm text-valley-deep">{t('notifications.markAll')}</Text>
              </Pressable>
            ) : null}
          </View>
        }
        renderItem={({ item: n }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${n.isRead ? '' : `${t('notifications.unread')}, `}${n.title}, ${n.body}`}
            onPress={() => open(n)}
            className="flex-row gap-3 rounded-card border border-line bg-card p-4"
          >
            <View className={`mt-1.5 h-2.5 w-2.5 rounded-pill ${n.isRead ? 'bg-transparent' : 'bg-saffron'}`} />
            <View className="flex-1 gap-1">
              <Text className={`text-base ${n.isRead ? 'text-muted-strong' : 'font-semibold text-navy'}`}>{n.title}</Text>
              <Text className="text-sm text-muted">{n.body}</Text>
              <Text className="text-xs text-muted">{when(n.createdAt)}</Text>
            </View>
          </Pressable>
        )}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl tintColor={COLOR.valley} refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => void list.refetch()} />
        }
        ListEmptyComponent={
          list.isPending ? (
            <ActivityIndicator color={COLOR.valley} className="py-10" />
          ) : list.isError ? (
            <View className="gap-4 py-10">
              <Text className="text-center text-base text-muted-strong">{errorMessage(t, list.error)}</Text>
              <PillButton kind="secondary" label={t('common.retry')} onPress={() => void list.refetch()} />
            </View>
          ) : (
            <Text className="py-10 text-center text-base text-muted">{t('notifications.empty')}</Text>
          )
        }
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={COLOR.valley} className="py-4" /> : undefined}
      />
    </Screen>
  );
}
