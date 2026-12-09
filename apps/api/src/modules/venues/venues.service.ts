import { Injectable, Logger } from '@nestjs/common';
import {
  ErrorCode,
  type ListVenuesQuery,
  type OwnVenue,
  type Page,
  type PublicVenue,
  REQUIRED_VENUE_DOCUMENTS,
  type RegisterVenueInput,
  type UpdateMyVenueInput,
  type UpdateVenueInput,
} from '@druk/shared';
import { AppException } from '../../common/exceptions/app.exception';
import { pageTake, toPage } from '../../common/pagination';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import { isOwnerEditable, ownerEditableWhere, ownVenueSelect, publicVenueSelect, toOwnVenue, toPublicVenue } from './venue.mapper';

export const venueNotFound = () => new AppException(404, ErrorCode.VENUE_NOT_FOUND, 'Venue not found');
export const notEditable = () =>
  new AppException(409, ErrorCode.VENUE_INVALID_STATE, 'This venue can no longer be edited here: it is under review or already approved');

/**
 * Venue registration (by the owner) and public reads. The owner's venue is always found by adminUserId = JWT userId,
 * never by an id from the request. Review decisions live in VenueReviewService.
 */
@Injectable()
export class VenuesService {
  private readonly logger = new Logger(VenuesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly storage: StorageService,
  ) {}

  // ───────────── Public ─────────────

  async list(query: ListVenuesQuery): Promise<Page<PublicVenue>> {
    const rows = await this.prisma.venue.findMany({
      where: {
        status: 'APPROVED',
        deletedAt: null,
        venueType: query.type,
        city: query.city ? { equals: query.city, mode: 'insensitive' } : undefined,
        id: query.cursor ? { lt: query.cursor } : undefined,
      },
      orderBy: { id: 'desc' },
      take: pageTake(query.limit),
      select: publicVenueSelect,
    });
    return toPage(rows, query.limit, toPublicVenue);
  }

  /** Only live venues are visible; pending, rejected and suspended ones are a plain 404. */
  async getPublic(id: string): Promise<PublicVenue> {
    const venue = await this.prisma.venue.findFirst({ where: { id, status: 'APPROVED', deletedAt: null }, select: publicVenueSelect });
    if (!venue) throw venueNotFound();
    return toPublicVenue(venue);
  }

  // ───────────── Owner ─────────────

  /** Creates a draft (PENDING, not yet submitted). One venue per account. */
  async register(userId: string, input: RegisterVenueInput): Promise<OwnVenue> {
    const existing = await this.prisma.venue.count({ where: { adminUserId: userId } });
    if (existing > 0) throw alreadyRegistered();
    try {
      const venue = await this.prisma.$transaction(async (tx) => {
        const created = await tx.venue.create({ data: { ...input, adminUserId: userId }, select: ownVenueSelect });
        await this.audit.record({ actorId: userId, action: 'venue.register', targetType: 'venue', targetId: created.id }, tx);
        return created;
      });
      return toOwnVenue(venue);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw alreadyRegistered();
      throw e;
    }
  }

  async getMine(userId: string): Promise<OwnVenue> {
    return toOwnVenue(await this.findMine(userId));
  }

  async updateMine(userId: string, input: UpdateMyVenueInput): Promise<OwnVenue> {
    const venue = await this.findMine(userId);
    // Conditional update: loses cleanly against a concurrent submit.
    const { count } = await this.prisma.venue.updateMany({ where: { id: venue.id, ...ownerEditableWhere }, data: input });
    if (count === 0) throw notEditable();
    return this.getMine(userId);
  }

  /** Draft or rejected -> submitted for review. Needs the required documents. Super admins are emailed. */
  async submit(userId: string): Promise<OwnVenue> {
    const venue = await this.findMine(userId);
    if (!isOwnerEditable(venue)) throw notEditable();
    const kinds = new Set(venue.documents.map((d) => d.kind));
    const missing = REQUIRED_VENUE_DOCUMENTS.filter((k) => !kinds.has(k));
    if (missing.length > 0) {
      throw new AppException(409, ErrorCode.VENUE_DOCUMENTS_MISSING, `Upload these documents first: ${missing.join(', ')}`);
    }

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.venue.updateMany({
        where: { id: venue.id, ...ownerEditableWhere },
        data: { status: 'PENDING', submittedAt: new Date(), rejectionReason: null },
      });
      if (count === 0) throw notEditable();
      await this.audit.record({ actorId: userId, action: 'venue.submit', targetType: 'venue', targetId: venue.id }, tx);
    });

    const admins = await this.prisma.user.findMany({ where: { role: 'SUPER_ADMIN', deletedAt: null }, select: { email: true } });
    if (admins.length === 0) this.logger.warn({ venueId: venue.id }, 'Venue submitted but no super admin exists to review it');
    await Promise.all(admins.map((a) => this.mail.send({ to: a.email, template: 'venue-submitted', venueName: venue.name })));
    return this.getMine(userId);
  }

  /**
   * Withdraw a registration that was never approved: hard delete (no bookings or payments can exist), which frees
   * the account to register again or be deleted. Approved venues are closed through support instead.
   */
  async withdraw(userId: string): Promise<void> {
    const venue = await this.findMine(userId);
    if (venue.approvedAt) {
      throw new AppException(409, ErrorCode.VENUE_INVALID_STATE, 'An approved venue cannot be withdrawn; contact support to close it');
    }
    const keys = await this.prisma.venueDocument.findMany({ where: { venueId: venue.id }, select: { s3Key: true } });
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.venue.deleteMany({ where: { id: venue.id, approvedAt: null } });
      if (count === 0) throw notEditable();
      await this.audit.record({ actorId: userId, action: 'venue.withdraw', targetType: 'venue', targetId: venue.id }, tx);
    });
    // After commit; a failure only leaves orphaned private files, so log it rather than fail the request.
    await this.storage.delete(keys.map((k) => k.s3Key)).catch((e: unknown) => {
      this.logger.error({ venueId: venue.id, err: e }, 'Failed to delete withdrawn venue files');
    });
  }

  // ───────────── Venue admin (approved venue) ─────────────

  /** PATCH /venues/:id. VenueScopeGuard has already checked the JWT venueId (or SUPER_ADMIN). */
  async updateLive(venueId: string, actorId: string, input: UpdateVenueInput): Promise<OwnVenue> {
    const { count } = await this.prisma.venue.updateMany({
      where: { id: venueId, deletedAt: null, status: { in: ['APPROVED', 'SUSPENDED'] } },
      data: input,
    });
    if (count === 0) throw venueNotFound();
    await this.audit.record({ actorId, action: 'venue.update', targetType: 'venue', targetId: venueId, metadata: { fields: Object.keys(input) } });
    const venue = await this.prisma.venue.findUniqueOrThrow({ where: { id: venueId }, select: ownVenueSelect });
    return toOwnVenue(venue);
  }

  // ───────────── Helpers ─────────────

  async findMine(userId: string) {
    const venue = await this.prisma.venue.findFirst({ where: { adminUserId: userId, deletedAt: null }, select: ownVenueSelect });
    if (!venue) throw venueNotFound();
    return venue;
  }
}

const alreadyRegistered = () =>
  new AppException(409, ErrorCode.VENUE_ALREADY_REGISTERED, 'This account already has a venue registration');
