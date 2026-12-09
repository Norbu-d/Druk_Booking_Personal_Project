import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiNoContentResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ZodResponse } from 'nestjs-zod';
import type { DocumentUploadUrlResponse, OwnVenue, VenueDocument } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { DocumentUploadUrlResponseDto, OwnVenueDto, VenueDocumentDto } from '../../common/dto/responses';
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
  @ZodResponse({ status: HttpStatus.OK, type: OwnVenueDto })
  get(@CurrentUser() auth: AuthUser): Promise<OwnVenue> {
    return this.venues.getMine(auth.userId);
  }

  @Patch()
  @ZodResponse({ status: HttpStatus.OK, type: OwnVenueDto })
  update(@CurrentUser() auth: AuthUser, @Body() body: UpdateMyVenueDto): Promise<OwnVenue> {
    return this.venues.updateMine(auth.userId, body);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async withdraw(@CurrentUser() auth: AuthUser): Promise<void> {
    await this.venues.withdraw(auth.userId);
  }

  @Post('submit')
  @ZodResponse({ status: HttpStatus.OK, type: OwnVenueDto })
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  submit(@CurrentUser() auth: AuthUser): Promise<OwnVenue> {
    return this.venues.submit(auth.userId);
  }

  @Post('documents/upload-url')
  @ZodResponse({ status: HttpStatus.OK, type: DocumentUploadUrlResponseDto })
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  uploadUrl(@CurrentUser() auth: AuthUser, @Body() body: DocumentUploadUrlDto): Promise<DocumentUploadUrlResponse> {
    return this.documents.createUploadUrl(auth.userId, body);
  }

  @Post('documents')
  @ZodResponse({ status: HttpStatus.CREATED, type: VenueDocumentDto })
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  confirm(@CurrentUser() auth: AuthUser, @Body() body: ConfirmDocumentDto): Promise<VenueDocument> {
    return this.documents.confirm(auth.userId, body);
  }

  @Delete('documents/:documentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async removeDocument(@CurrentUser() auth: AuthUser, @Param('documentId', ParseUUIDPipe) documentId: string): Promise<void> {
    await this.documents.remove(auth.userId, documentId);
  }
}
