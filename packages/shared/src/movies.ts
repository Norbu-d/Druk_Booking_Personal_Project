import { z } from 'zod';
import { scheduleSchema } from './bookings';

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const posterUrl = z.url({ protocol: /^https$/, message: 'Use an https:// image link' }).max(2048);

/** Soft cap per venue (the admin list is unpaged). */
export const MAX_MOVIES_PER_VENUE = 300;

/** POST /venues/:venueId/movies: a film the venue screens, picked when adding showtimes. */
export const createMovieSchema = z.object({
  title: text(1, 160),
  synopsis: text(1, 2000).optional(),
  posterUrl: posterUrl.optional(),
  /** Feature length; showtimes default their end time from it. */
  runtimeMinutes: z.number().int().min(1).max(600),
  /** Certificate as printed (e.g. U, PG, 15+, A). */
  rating: text(1, 16).optional(),
  language: text(1, 40).optional(),
});
export type CreateMovieInput = z.infer<typeof createMovieSchema>;

/** PATCH /venues/:venueId/movies/:movieId: null clears an optional field. Upcoming showtimes take the new title, synopsis and poster. */
export const updateMovieSchema = z
  .object({
    title: text(1, 160),
    synopsis: text(1, 2000).nullable(),
    posterUrl: posterUrl.nullable(),
    runtimeMinutes: z.number().int().min(1).max(600),
    rating: text(1, 16).nullable(),
    language: text(1, 40).nullable(),
  })
  .partial()
  .refine((m) => Object.keys(m).length > 0, { message: 'Nothing to change' });
export type UpdateMovieInput = z.infer<typeof updateMovieSchema>;

/** What customers see of a film. */
export const publicMovieSchema = z.object({
  id: z.uuid(),
  venueId: z.uuid(),
  title: z.string(),
  synopsis: z.string().nullable(),
  posterUrl: z.string().nullable(),
  runtimeMinutes: z.number().int(),
  rating: z.string().nullable(),
  language: z.string().nullable(),
});
export type PublicMovie = z.infer<typeof publicMovieSchema>;

/** The venue's own view: archived films stay listed so past showtimes keep their link. */
export const movieSchema = publicMovieSchema.extend({
  archivedAt: z.iso.datetime().nullable(),
  /** Showtimes that have not ended yet. */
  upcomingShows: z.number().int(),
  createdAt: z.iso.datetime(),
});
export type Movie = z.infer<typeof movieSchema>;

/** GET /movies: films with bookable showtimes at live venues, soonest first. */
export const nowShowingQuerySchema = z.object({
  city: text(2, 80).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type NowShowingQuery = z.infer<typeof nowShowingQuerySchema>;

export const nowShowingSchema = publicMovieSchema.extend({
  venueName: z.string(),
  venueCity: z.string(),
  venueTimezone: z.string(),
  nextShow: z.iso.datetime(),
});
export type NowShowing = z.infer<typeof nowShowingSchema>;

/** GET /movies/:id: the film and its bookable showtimes in the next two weeks. */
export const movieDetailSchema = publicMovieSchema.extend({
  venueName: z.string(),
  venueCity: z.string(),
  venueTimezone: z.string(),
  schedules: z.array(scheduleSchema),
});
export type MovieDetail = z.infer<typeof movieDetailSchema>;
