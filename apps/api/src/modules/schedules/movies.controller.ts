import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { type Movie, type MovieDetail, type NowShowing, Role } from '@druk/shared';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { VenueScoped } from '../../common/decorators/venue-scoped.decorator';
import { MovieDetailDto, MovieDto, MovieListDto, NowShowingListDto } from '../../common/dto/responses';
import { CreateMovieDto, NowShowingQueryDto, UpdateMovieDto } from './movies.dto';
import { MoviesService } from './movies.service';

const uuid = new ParseUUIDPipe();

/** A venue's film catalogue: that venue's admin (JWT vid) or a super admin. */
@Controller('venues/:venueId/movies')
@Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
@VenueScoped()
export class VenueMoviesController {
  constructor(private readonly movies: MoviesService) {}

  @Get()
  @ZodResponse({ status: HttpStatus.OK, type: MovieListDto })
  list(@Param('venueId', uuid) venueId: string, @CurrentUser() auth: AuthUser): Promise<{ items: Movie[] }> {
    return this.movies.list(venueId, auth);
  }

  @Post()
  @ZodResponse({ status: HttpStatus.CREATED, type: MovieDto })
  create(@Param('venueId', uuid) venueId: string, @CurrentUser() auth: AuthUser, @Body() body: CreateMovieDto): Promise<Movie> {
    return this.movies.create(venueId, auth, body);
  }

  @Patch(':movieId')
  @ZodResponse({ status: HttpStatus.OK, type: MovieDto })
  update(@Param('venueId', uuid) venueId: string, @Param('movieId', uuid) movieId: string, @CurrentUser() auth: AuthUser, @Body() body: UpdateMovieDto): Promise<Movie> {
    return this.movies.update(venueId, auth, movieId, body);
  }

  @Post(':movieId/archive')
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ status: HttpStatus.OK, type: MovieDto })
  archive(@Param('venueId', uuid) venueId: string, @Param('movieId', uuid) movieId: string, @CurrentUser() auth: AuthUser): Promise<Movie> {
    return this.movies.archive(venueId, auth, movieId, true);
  }

  @Post(':movieId/restore')
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ status: HttpStatus.OK, type: MovieDto })
  restore(@Param('venueId', uuid) venueId: string, @Param('movieId', uuid) movieId: string, @CurrentUser() auth: AuthUser): Promise<Movie> {
    return this.movies.archive(venueId, auth, movieId, false);
  }
}

/** Public film pages for the customer app. */
@Controller('movies')
export class MoviesController {
  constructor(private readonly movies: MoviesService) {}

  /** Films with bookable showtimes at live venues, soonest first (optionally in one city). */
  @Get()
  @Public()
  @ZodResponse({ status: HttpStatus.OK, type: NowShowingListDto })
  nowShowing(@Query() query: NowShowingQueryDto): Promise<{ items: NowShowing[] }> {
    return this.movies.nowShowing(query);
  }

  /** One film with its bookable showtimes in the next two weeks. */
  @Get(':id')
  @Public()
  @ZodResponse({ status: HttpStatus.OK, type: MovieDetailDto })
  detail(@Param('id', uuid) id: string): Promise<MovieDetail> {
    return this.movies.detail(id);
  }
}
