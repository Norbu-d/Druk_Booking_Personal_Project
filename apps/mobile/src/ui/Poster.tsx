import { Ionicons } from '@expo/vector-icons';
import { Image, View } from 'react-native';
import { COLOR } from './theme';

const SIZES = { sm: 'h-16 w-11 rounded-lg', md: 'h-48 w-32 rounded-2xl', lg: 'h-60 w-40 rounded-2xl' } as const;

/** Film poster at 2:3, or a film icon when the venue gave no image. Decorative: the title is always shown beside it. */
export function Poster({ url, size }: { url: string | null; size: keyof typeof SIZES }) {
  const box = `${SIZES[size]} overflow-hidden`;
  if (url) return <Image accessible={false} source={{ uri: url }} className={box} resizeMode="cover" />;
  return (
    <View accessible={false} className={`${box} items-center justify-center border border-line bg-haze/30`}>
      <Ionicons name="film" size={size === 'sm' ? 18 : 40} color={COLOR.valley} />
    </View>
  );
}
