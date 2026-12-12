import type { CreateMovieInput, Movie, UpdateMovieInput } from '@druk/shared';
import { toApiError } from './api';
import { api, withRefresh } from './session';

function ok<T>({ data, error, response }: { data?: T; error?: unknown; response: Response }): T {
  if (error !== undefined || !response.ok || data === undefined) throw toApiError(error, response.status);
  return data;
}

export const moviesQuery = (venueId: string) => ['movies', venueId] as const;

/** The venue's films: active ones by title, then archived. */
export async function listMovies(venueId: string): Promise<Movie[]> {
  return ok(await withRefresh(() => api.GET('/api/v1/venues/{venueId}/movies', { params: { path: { venueId } } }))).items;
}

export async function createMovie(venueId: string, input: CreateMovieInput): Promise<Movie> {
  return ok(await withRefresh(() => api.POST('/api/v1/venues/{venueId}/movies', { params: { path: { venueId } }, body: input })));
}

/** Upcoming showtimes of the film take the new title, synopsis and poster. */
export async function updateMovie(venueId: string, movieId: string, input: UpdateMovieInput): Promise<Movie> {
  return ok(await withRefresh(() => api.PATCH('/api/v1/venues/{venueId}/movies/{movieId}', { params: { path: { venueId, movieId } }, body: input })));
}

export async function setMovieArchived(venueId: string, movieId: string, archived: boolean): Promise<Movie> {
  const params = { params: { path: { venueId, movieId } } };
  return ok(
    await withRefresh(() =>
      archived ? api.POST('/api/v1/venues/{venueId}/movies/{movieId}/archive', params) : api.POST('/api/v1/venues/{venueId}/movies/{movieId}/restore', params),
    ),
  );
}
