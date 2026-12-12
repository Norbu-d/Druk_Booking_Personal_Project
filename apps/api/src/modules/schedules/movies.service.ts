import { Injectable } from '@nestjs/common';
import {
  type CreateMovieInput,
  ErrorCode,
  MAX_MOVIES_PER_VENUE,
  type Movie,
  type MovieDetail,
  type NowShowing,
  type NowShowingQuery,
  type PublicMovie,
  type UpdateMovieInput,
} from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { bookableScheduleWhere, scheduleSelect, toSchedule } from './schedule.mapper';
import { manageableVenue } from './venue-access';

export const movieNotFound = () => new AppException(404, ErrorCode.MOVIE_NOT_FOUND, 'Movie not found');
const DETAIL_DAYS = 14;
const DETAIL_MAX_SHOWS = 200;

const publicMovieSelect = {
  id: true,
  venueId: true,
  title: true,
  synopsis: true,
  posterUrl: true,
  runtimeMinutes: true,
  rating: true,
  language: true,
} as const;
const movieSelect = { ...publicMovieSelect, archivedAt: true, createdAt: true } as const;
type MovieRow = Prisma.MovieGetPayload<{ select: typeof movieSelect }>;

const toPublicMovie = (m: Prisma.MovieGetPayload<{ select: typeof publicMovieSelect }>): PublicMovie => ({
  id: m.id,
  venueId: m.venueId,
  title: m.title,
  synopsis: m.synopsis,
  posterUrl: m.posterUrl,
  runtimeMinutes: m.runtimeMinutes,
  rating: m.rating,
  language: m.language,
});
const toMovie = (m: MovieRow, upcomingShows: number): Movie => ({
  ...toPublicMovie(m),
  archivedAt: m.archivedAt?.toISOString() ?? null,
  upcomingShows,
  createdAt: m.createdAt.toISOString(),
});

/** Showtimes that are still to come (not cancelled, not ended). */
const upcomingShowWhere = (now: Date) => ({ deletedAt: null, status: { not: 'CANCELLED' }, endTime: { gt: now } }) satisfies Prisma.ScheduleWhereInput;

/** Films a cinema screens: the venue's catalogue (admin) and what customers can book (public). */
@Injectable()
export class MoviesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Venue catalogue: active films by title, then archived ones. */
  async list(venueId: string, auth: AuthUser): Promise<{ items: Movie[] }> {
    await manageableVenue(this.prisma, venueId, auth);
    const rows = await this.prisma.movie.findMany({
      where: { venueId },
      orderBy: [{ archivedAt: { sort: 'desc', nulls: 'first' } }, { title: 'asc' }],
      take: MAX_MOVIES_PER_VENUE * 2,
      select: { ...movieSelect, _count: { select: { schedules: { where: upcomingShowWhere(new Date()) } } } },
    });
    return { items: rows.map((m) => toMovie(m, m._count.schedules)) };
  }

  async create(venueId: string, auth: AuthUser, input: CreateMovieInput): Promise<Movie> {
    await manageableVenue(this.prisma, venueId, auth);
    // Soft cap (a race can pass it by one or two): only there to keep the unpaged list bounded.
    if ((await this.prisma.movie.count({ where: { venueId, archivedAt: null } })) >= MAX_MOVIES_PER_VENUE) {
      throw new AppException(409, ErrorCode.MOVIE_LIMIT_REACHED, `Archive old films first (at most ${MAX_MOVIES_PER_VENUE} active)`);
    }
    const row = await this.prisma.movie.create({
      data: {
        venueId,
        title: input.title,
        synopsis: input.synopsis ?? null,
        posterUrl: input.posterUrl ?? null,
        runtimeMinutes: input.runtimeMinutes,
        rating: input.rating ?? null,
        language: input.language ?? null,
      },
      select: movieSelect,
    });
    return toMovie(row, 0);
  }

  /** Edits the film; showtimes that have not started take the new title, synopsis and poster in the same transaction. */
  async update(venueId: string, auth: AuthUser, movieId: string, input: UpdateMovieInput): Promise<Movie> {
    await manageableVenue(this.prisma, venueId, auth);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.movie.updateMany({ where: { id: movieId, venueId }, data: input });
      if (count === 0) throw movieNotFound();
      const snapshot = {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.synopsis !== undefined ? { description: input.synopsis } : {}),
        ...(input.posterUrl !== undefined ? { posterUrl: input.posterUrl } : {}),
      };
      if (Object.keys(snapshot).length > 0) {
        await tx.schedule.updateMany({ where: { movieId, venueId, deletedAt: null, status: 'UPCOMING', startTime: { gt: now } }, data: snapshot });
      }
    });
    return this.one(venueId, movieId);
  }

  /** Hides the film from the showtime picker; its showtimes stay as they are. Idempotent. */
  async archive(venueId: string, auth: AuthUser, movieId: string, archived: boolean): Promise<Movie> {
    await manageableVenue(this.prisma, venueId, auth);
    const { count } = await this.prisma.movie.updateMany({
      where: { id: movieId, venueId, archivedAt: archived ? null : { not: null } },
      data: { archivedAt: archived ? new Date() : null },
    });
    if (count === 0 && !(await this.prisma.movie.count({ where: { id: movieId, venueId } }))) throw movieNotFound();
    return this.one(venueId, movieId);
  }

  /** The film a new showtime screens: must belong to the venue and not be archived. */
  async forShowtime(venueId: string, movieId: string): Promise<{ id: string; title: string; synopsis: string | null; posterUrl: string | null }> {
    const m = await this.prisma.movie.findFirst({ where: { id: movieId, venueId }, select: { id: true, title: true, synopsis: true, posterUrl: true, archivedAt: true } });
    if (!m) throw movieNotFound();
    if (m.archivedAt) throw new AppException(409, ErrorCode.MOVIE_ARCHIVED, 'This film is archived; restore it first');
    return m;
  }

  /** Public: films with a bookable showtime ahead, at live venues, soonest showtime first. */
  async nowShowing(query: NowShowingQuery): Promise<{ items: NowShowing[] }> {
    const now = new Date();
    const showWhere = { ...bookableScheduleWhere, startTime: { gt: now } } satisfies Prisma.ScheduleWhereInput;
    const rows = await this.prisma.movie.findMany({
      where: {
        venue: { status: 'APPROVED', deletedAt: null, ...(query.city ? { city: { equals: query.city, mode: 'insensitive' } } : {}) },
        schedules: { some: showWhere },
      },
      take: 500,
      select: {
        ...publicMovieSelect,
        venue: { select: { name: true, city: true, timezone: true } },
        schedules: { where: showWhere, orderBy: { startTime: 'asc' }, take: 1, select: { startTime: true } },
      },
    });
    return {
      items: rows
        .filter((m) => m.schedules[0])
        .map((m) => ({ ...toPublicMovie(m), venueName: m.venue.name, venueCity: m.venue.city, venueTimezone: m.venue.timezone, nextShow: m.schedules[0]!.startTime.toISOString() }))
        .sort((a, b) => a.nextShow.localeCompare(b.nextShow) || a.title.localeCompare(b.title))
        .slice(0, query.limit),
    };
  }

  /** Public: one film and its bookable showtimes in the next two weeks. Archived films still show while they have showtimes. */
  async detail(movieId: string): Promise<MovieDetail> {
    const now = new Date();
    const m = await this.prisma.movie.findFirst({
      where: { id: movieId, venue: { status: 'APPROVED', deletedAt: null } },
      select: {
        ...publicMovieSelect,
        archivedAt: true,
        venue: { select: { name: true, city: true, timezone: true } },
        schedules: {
          where: { ...bookableScheduleWhere, startTime: { gt: now, lt: new Date(now.getTime() + DETAIL_DAYS * 86_400_000) } },
          orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
          take: DETAIL_MAX_SHOWS,
          select: scheduleSelect,
        },
      },
    });
    if (!m || (m.archivedAt && m.schedules.length === 0)) throw movieNotFound();
    return {
      ...toPublicMovie(m),
      venueName: m.venue.name,
      venueCity: m.venue.city,
      venueTimezone: m.venue.timezone,
      schedules: m.schedules.map(toSchedule),
    };
  }

  private async one(venueId: string, movieId: string): Promise<Movie> {
    const m = await this.prisma.movie.findFirst({
      where: { id: movieId, venueId },
      select: { ...movieSelect, _count: { select: { schedules: { where: upcomingShowWhere(new Date()) } } } },
    });
    if (!m) throw movieNotFound();
    return toMovie(m, m._count.schedules);
  }
}
