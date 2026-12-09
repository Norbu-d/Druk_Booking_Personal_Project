import {
  adminListVenuesQuerySchema,
  confirmDocumentSchema,
  documentUploadUrlSchema,
  listVenuesQuerySchema,
  registerVenueSchema,
  updateMyVenueSchema,
  updateVenueSchema,
  venueReasonSchema,
} from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

export class RegisterVenueDto extends createZodDto(registerVenueSchema) {}
export class UpdateMyVenueDto extends createZodDto(updateMyVenueSchema) {}
export class UpdateVenueDto extends createZodDto(updateVenueSchema) {}
export class DocumentUploadUrlDto extends createZodDto(documentUploadUrlSchema) {}
export class ConfirmDocumentDto extends createZodDto(confirmDocumentSchema) {}
export class VenueReasonDto extends createZodDto(venueReasonSchema) {}
export class ListVenuesQueryDto extends createZodDto(listVenuesQuerySchema) {}
export class AdminListVenuesQueryDto extends createZodDto(adminListVenuesQuerySchema) {}
