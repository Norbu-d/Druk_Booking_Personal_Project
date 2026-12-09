import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  type ConfirmDocumentInput,
  type DocumentUploadUrlInput,
  type DocumentUploadUrlResponse,
  type DocumentUrlResponse,
  ErrorCode,
  MAX_UPLOAD_BYTES,
  MAX_VENUE_DOCUMENTS,
  type VenueDocument,
} from '@druk/shared';
import { AppException } from '../../common/exceptions/app.exception';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { detectImageType, SIGNATURE_BYTES } from '../../storage/image-signature';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { isOwnerEditable, toVenueDocument, venueDocumentSelect } from './venue.mapper';
import { notEditable, VenuesService } from './venues.service';

const UPLOAD_URL_TTL_SECONDS = 300;
const VIEW_URL_TTL_SECONDS = 300;

const invalid = (message: string) => new AppException(400, ErrorCode.DOCUMENT_INVALID, message);
const docNotFound = () => new AppException(404, ErrorCode.DOCUMENT_NOT_FOUND, 'Document not found');
const limitReached = () =>
  new AppException(409, ErrorCode.DOCUMENT_LIMIT_REACHED, `A venue can have at most ${MAX_VENUE_DOCUMENTS} documents`);

/**
 * Registration documents (license, owner ID, photos). Flow: ask for an upload URL -> PUT the file straight to the
 * bucket -> confirm. Confirm re-checks the stored object (size, magic bytes) because the client is not trusted.
 * Keys are random and scoped to the venue: venues/<venueId>/<uuid>.
 */
@Injectable()
export class VenueDocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly venues: VenuesService,
    private readonly audit: AuditService,
  ) {}

  async createUploadUrl(userId: string, input: DocumentUploadUrlInput): Promise<DocumentUploadUrlResponse> {
    const venue = await this.editableVenue(userId);
    if (venue.documents.length >= MAX_VENUE_DOCUMENTS) throw limitReached();
    const key = `venues/${venue.id}/${randomUUID()}`;
    const { url, headers } = await this.storage.presignPut(key, input.contentType, input.sizeBytes, UPLOAD_URL_TTL_SECONDS);
    return { key, uploadUrl: url, headers, expiresAt: new Date(Date.now() + UPLOAD_URL_TTL_SECONDS * 1000).toISOString() };
  }

  async confirm(userId: string, input: ConfirmDocumentInput): Promise<VenueDocument> {
    const venue = await this.editableVenue(userId);
    // The key must be one we could have issued for this venue: no claiming another venue's files.
    const keyPattern = new RegExp(`^venues/${venue.id}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`);
    if (!keyPattern.test(input.key)) throw invalid('Unknown upload key');
    if (venue.documents.length >= MAX_VENUE_DOCUMENTS) throw limitReached();

    const stored = await this.storage.head(input.key);
    if (!stored) throw invalid('Upload not found: upload the file before confirming');
    const detected = stored.sizeBytes > 0 && stored.sizeBytes <= MAX_UPLOAD_BYTES
      ? detectImageType(await this.storage.readStart(input.key, SIGNATURE_BYTES))
      : null;
    if (!detected || detected !== stored.contentType) {
      await this.storage.delete([input.key]);
      throw invalid('The file must be a JPEG, PNG or WebP image up to 5 MB');
    }

    try {
      const doc = await this.prisma.venueDocument.create({
        data: { venueId: venue.id, kind: input.kind, s3Key: input.key, contentType: detected, sizeBytes: stored.sizeBytes },
        select: venueDocumentSelect,
      });
      return toVenueDocument(doc);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new AppException(409, ErrorCode.CONFLICT, 'This upload was already added');
      }
      throw e;
    }
  }

  async remove(userId: string, documentId: string): Promise<void> {
    const venue = await this.editableVenue(userId);
    const doc = await this.prisma.venueDocument.findFirst({ where: { id: documentId, venueId: venue.id }, select: { s3Key: true } });
    if (!doc) throw docNotFound();
    await this.prisma.venueDocument.delete({ where: { id: documentId } });
    await this.storage.delete([doc.s3Key]);
  }

  /** Super admin: a short-lived link to view one document. Viewing ID documents is audited. */
  async adminViewUrl(actorId: string, venueId: string, documentId: string): Promise<DocumentUrlResponse> {
    const doc = await this.prisma.venueDocument.findFirst({ where: { id: documentId, venueId }, select: { s3Key: true, kind: true } });
    if (!doc) throw docNotFound();
    const url = await this.storage.presignGet(doc.s3Key, VIEW_URL_TTL_SECONDS);
    await this.audit.record({
      actorId,
      action: 'venue.document.view',
      targetType: 'venue',
      targetId: venueId,
      metadata: { documentId, kind: doc.kind },
    });
    return { url, expiresAt: new Date(Date.now() + VIEW_URL_TTL_SECONDS * 1000).toISOString() };
  }

  private async editableVenue(userId: string) {
    const venue = await this.venues.findMine(userId);
    if (!isOwnerEditable(venue)) throw notEditable();
    return venue;
  }
}
