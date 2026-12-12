import { Ionicons } from '@expo/vector-icons';
import type { PublicVenue, VenueType } from '@druk/shared';
import { useTranslation } from 'react-i18next';
import { Image, Text, View } from 'react-native';
import type { IconName } from './TabBar';

export const VENUE_ICON: Record<VenueType, IconName> = {
  CINEMA: 'film',
  FOOTBALL: 'football',
  FUTSAL: 'football',
  BASKETBALL: 'basketball',
  ARCHERY: 'locate',
  EVENT: 'musical-notes',
  HOTEL: 'bed',
};

/** Dark translucent card for the 2-column venue grid. */
export function VenueCard({ venue }: { venue: PublicVenue }) {
  const { t } = useTranslation();
  return (
    <View accessible accessibilityRole="button" accessibilityLabel={`${venue.name}, ${t(`venueType.${venue.venueType}`)}, ${venue.city}`} className="flex-1 overflow-hidden rounded-card border border-ink-line bg-ink-raised">
      {venue.coverImageUrl ? (
        <Image source={{ uri: venue.coverImageUrl }} className="h-28 w-full" resizeMode="cover" />
      ) : (
        <View className="h-28 w-full items-center justify-center bg-glow/40">
          <Ionicons name={VENUE_ICON[venue.venueType]} size={36} color="#f5b82e" />
        </View>
      )}
      <View className="gap-1 p-4">
        <Text numberOfLines={2} className="text-base font-semibold text-white">
          {venue.name}
        </Text>
        <Text numberOfLines={1} className="text-xs text-muted">
          {t(`venueType.${venue.venueType}`)} · {venue.city}
        </Text>
      </View>
    </View>
  );
}
