import { Injectable } from '@nestjs/common';
import { type CreateResourceInput, ErrorCode, MAX_RESOURCES_PER_VENUE, type Resource, type UpdateResourceInput } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { isUniqueViolation } from '../../common/db-errors';
import { AppException } from '../../common/exceptions/app.exception';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { resourceSelect, toResource } from './schedule.mapper';
import { manageableVenue } from './venue-access';

const nameTaken = () => new AppException(409, ErrorCode.RESOURCE_NAME_TAKEN, 'This venue already has a hall or court with that name');
export const resourceNotFound = () => new AppException(404, ErrorCode.RESOURCE_NOT_FOUND, 'Hall or court not found');

/** Halls and courts of a venue (venue admin of that venue, or super admin). */
@Injectable()
export class ResourcesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(venueId: string, auth: AuthUser): Promise<{ items: Resource[] }> {
    await manageableVenue(this.prisma, venueId, auth);
    const rows = await this.prisma.resource.findMany({ where: { venueId, deletedAt: null }, orderBy: { name: 'asc' }, take: MAX_RESOURCES_PER_VENUE * 2, select: resourceSelect });
    return { items: rows.map(toResource) };
  }

  async create(venueId: string, auth: AuthUser, input: CreateResourceInput): Promise<Resource> {
    await manageableVenue(this.prisma, venueId, auth);
    // Soft cap (a race can pass it by one or two): only there to keep the unpaged list bounded.
    if ((await this.prisma.resource.count({ where: { venueId, deletedAt: null } })) >= MAX_RESOURCES_PER_VENUE) {
      throw new AppException(409, ErrorCode.RESOURCE_LIMIT_REACHED, `A venue can have at most ${MAX_RESOURCES_PER_VENUE} halls or courts`);
    }
    try {
      const row = await this.prisma.resource.create({
        data: { venueId, name: input.name, seatLayout: input.seatLayout ?? Prisma.DbNull },
        select: resourceSelect,
      });
      return toResource(row);
    } catch (e) {
      if (isUniqueViolation(e)) throw nameTaken();
      throw e;
    }
  }

  async rename(venueId: string, auth: AuthUser, resourceId: string, input: UpdateResourceInput): Promise<Resource> {
    await manageableVenue(this.prisma, venueId, auth);
    try {
      const { count } = await this.prisma.resource.updateMany({ where: { id: resourceId, venueId, deletedAt: null }, data: { name: input.name } });
      if (count === 0) throw resourceNotFound();
    } catch (e) {
      if (isUniqueViolation(e)) throw nameTaken();
      throw e;
    }
    return toResource(await this.prisma.resource.findUniqueOrThrow({ where: { id: resourceId }, select: resourceSelect }));
  }

  /** Soft delete; refused while it has schedules that have not ended. */
  async remove(venueId: string, auth: AuthUser, resourceId: string): Promise<void> {
    await manageableVenue(this.prisma, venueId, auth);
    const resource = await this.prisma.resource.findFirst({ where: { id: resourceId, venueId, deletedAt: null }, select: { id: true } });
    if (!resource) throw resourceNotFound();
    const live = await this.prisma.schedule.count({
      where: { resourceId, deletedAt: null, status: { not: 'CANCELLED' }, endTime: { gt: new Date() } },
    });
    if (live > 0) throw new AppException(409, ErrorCode.RESOURCE_HAS_SCHEDULES, 'Cancel its upcoming schedules first');
    await this.prisma.resource.update({ where: { id: resourceId }, data: { deletedAt: new Date() } });
  }
}
