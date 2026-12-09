import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { DocumentUploadUrlResponse, OwnVenue, VenueDocument } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { VenueDocumentsService } from './venue-documents.service';
import { ConfirmDocumentDto, DocumentUploadUrlDto, UpdateMyVenueDto } from './venues.dto';
import { VenuesService } from './venues.service';

/**
 * The signed-in owner's own registration. No venue id in any path: the venue is looked up by the JWT user.
 * Registered before VenuesController so /venues/mine is not taken for /venues/:id.
 */
@Controller('venues/mine')
export class MyVenueController {
  constructor(
    private readonly venues: VenuesService,
    private readonly documents: VenueDocumentsService,
  ) {}

  @Get()
  get(@CurrentUser() auth: AuthUser): Promise<OwnVenue> {
    return this.venues.getMine(auth.userId);
  }

  @Patch()
  update(@CurrentUser() auth: AuthUser, @Body() body: UpdateMyVenueDto): Promise<OwnVenue> {
    return this.venues.updateMine(auth.userId, body);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async withdraw(@CurrentUser() auth: AuthUser): Promise<void> {
    await this.venues.withdraw(auth.userId);
  }

  @Post('submit')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  submit(@CurrentUser() auth: AuthUser): Promise<OwnVenue> {
    return this.venues.submit(auth.userId);
  }

  @Post('documents/upload-url')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  uploadUrl(@CurrentUser() auth: AuthUser, @Body() body: DocumentUploadUrlDto): Promise<DocumentUploadUrlResponse> {
    return this.documents.createUploadUrl(auth.userId, body);
  }

  @Post('documents')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  confirm(@CurrentUser() auth: AuthUser, @Body() body: ConfirmDocumentDto): Promise<VenueDocument> {
    return this.documents.confirm(auth.userId, body);
  }

  @Delete('documents/:documentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeDocument(@CurrentUser() auth: AuthUser, @Param('documentId', ParseUUIDPipe) documentId: string): Promise<void> {
    await this.documents.remove(auth.userId, documentId);
  }
}
