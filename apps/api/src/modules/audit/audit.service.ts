import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditEntry {
  /** The user who acted (from the JWT). null for system actions. */
  actorId: string | null;
  /** dot.separated verb, e.g. venue.approve */
  action: string;
  targetType: 'venue' | 'user' | 'booking' | 'payment' | 'payout';
  targetId: string;
  /** Never put secrets, tokens or full emails here. */
  metadata?: Prisma.InputJsonObject;
}

/** Append-only record of privileged actions. Pass the transaction client so the entry commits with the change it records. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry, tx: Prisma.TransactionClient = this.prisma): Promise<void> {
    await tx.auditLog.create({
      data: {
        actorId: entry.actorId,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        metadata: entry.metadata,
      },
    });
  }
}
