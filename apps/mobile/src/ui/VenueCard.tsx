import { Ionicons } from '@expo/vector-icons';
import type { PublicVenue, VenueType } from '@druk/shared';
import { useTranslation } from 'react-i18next';
import { Image, Text, View } from 'react-native';
import type { IconName } from './TabBar';
import { COLOR, venuePhoto } from './theme';

export const VENUE_ICON: Record<VenueType, IconName> = {
  CINEMA: 'film',
  FOOTBALL: 'football',
  FUTSAL: 'football',
  BASKETBALL: 'basketball',
  ARCHERY: 'locate',
  EVENT: 'musical-notes',
  HOTEL: 'bed',
};

/** White card for the 2-column venue grid: the venue's cover (or a photo of its kind) with a frosted type chip. */
export function VenueCard({ venue }: { venue: PublicVenue }) {
  const { t } = useTranslation();
  const type = t(`venueType.${venue.venueType}`);
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${venue.name}, ${type}, ${venue.city}`}
      className="flex-1 overflow-hidden rounded-card border border-line bg-card"
    >
      <View>
        <Image
          source={venue.coverImageUrl ? { uri: venue.coverImageUrl } : venuePhoto(venue.venueType)}
          style={{ width: '100%', height: 112 }}
          resizeMode="cover"
        />
        <View className="absolute left-2 top-2 flex-row items-center gap-1 rounded-pill bg-white/90 px-2.5 py-1">
          <Ionicons name={VENUE_ICON[venue.venueType]} size={12} color={COLOR.navy} />
          <Text className="text-xs font-semibold text-navy">{type}</Text>
        </View>
      </View>
      <View className="gap-1 p-4">
        <Text numberOfLines={2} className="text-base font-semibold text-navy">
          {venue.name}
        </Text>
        <Text numberOfLines={1} className="text-xs text-muted">
          {venue.city}
        </Text>
      </View>
    </View>
  );
}
