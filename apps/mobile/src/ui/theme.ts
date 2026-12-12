import type { VenueType } from '@druk/shared';
import type { ImageSourcePropType } from 'react-native';
import cinema from '../../assets/img/cinema.webp';
import dordenma from '../../assets/img/dordenma.webp';
import dzong from '../../assets/img/dzong.webp';
import futsal from '../../assets/img/futsal.webp';
import taktsang from '../../assets/img/taktsang.webp';

/** Colours needed outside class names (icon, spinner and tint props). Keep in step with tailwind.config.js. */
export const COLOR = {
  mist: '#eaf1f9',
  navy: '#0e2742',
  valley: '#3d6ea6',
  valleyDeep: '#2a5487',
  muted: '#52688a',
  placeholder: '#8a9bb3',
  saffron: '#f2a23c',
  white: '#ffffff',
} as const;

/** Bundled photos (credits in assets/img/CREDITS.md). */
export const PHOTO = { taktsang, dordenma, cinema, futsal, dzong };

/** Stand-in photo for a venue that has no cover of its own. */
export function venuePhoto(type: VenueType): ImageSourcePropType {
  if (type === 'CINEMA') return cinema;
  if (type === 'FUTSAL' || type === 'FOOTBALL' || type === 'BASKETBALL') return futsal;
  return dzong;
}
