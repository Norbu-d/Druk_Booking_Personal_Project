import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { type AdminVenue, type DocumentUrlResponse, type Page, Role } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { VenueDocumentsService } from './venue-documents.service';
import { VenueReviewService } from './venue-review.service';
import { AdminListVenuesQueryDto, VenueReasonDto } from './venues.dto';

/** Super admin venue review. Every decision is audited and emailed to the owner. */
@Controller('admin/venues')
@Roles(Role.SUPER_ADMIN)
export class AdminVenuesController {
  constructor(
    private readonly review: VenueReviewService,
    private readonly documents: VenueDocumentsService,
  ) {}

  /** Default: the review queue (submitted, pending), oldest first. */
  @Get()
  list(@Query() query: AdminListVenuesQueryDto): Promise<Page<AdminVenue>> {
    return this.review.list(query);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string): Promise<AdminVenue> {
    return this.review.get(id);
  }

  @Get(':id/documents/:documentId/url')
  documentUrl(
    @CurrentUser() auth: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<DocumentUrlResponse> {
    return this.documents.adminViewUrl(auth.userId, id, documentId);
  }

  @Patch(':id/approve')
  approve(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<AdminVenue> {
    return this.review.approve(auth.userId, id);
  }

  @Patch(':id/reject')
  reject(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: VenueReasonDto): Promise<AdminVenue> {
    return this.review.reject(auth.userId, id, body);
  }

  @Patch(':id/suspend')
  suspend(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: VenueReasonDto): Promise<AdminVenue> {
    return this.review.suspend(auth.userId, id, body);
  }

  @Patch(':id/reinstate')
  reinstate(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<AdminVenue> {
    return this.review.reinstate(auth.userId, id);
  }
}
