import { Injectable } from '@nestjs/common';
import {
  type AdminListSupportTicketsQuery,
  type AdminSupportTicket,
  type AdminSupportTicketDetail,
  type CreateSupportTicketInput,
  ErrorCode,
  type ListSupportTicketsQuery,
  type Page,
  type SupportReplyInput,
  type SupportTicket,
  type SupportTicketDetail,
  SupportTicketStatus,
} from '@druk/shared';
import { AppException } from '../../common/exceptions/app.exception';
import { pageTake, toPage } from '../../common/pagination';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

const summarySelect = {
  id: true,
  subject: true,
  status: true,
  bookingId: true,
  createdAt: true,
  updatedAt: true,
  booking: { select: { schedule: { select: { title: true } }, venue: { select: { name: true } } } },
} satisfies Prisma.SupportTicketSelect;

const adminSelect = {
  ...summarySelect,
  user: { select: { id: true, fullName: true, email: true, phone: true } },
  assignedTo: { select: { fullName: true } },
} satisfies Prisma.SupportTicketSelect;

const messagesSelect = {
  body: true,
  messages: { orderBy: { createdAt: 'asc' }, select: { id: true, fromSupport: true, body: true, createdAt: true, author: { select: { fullName: true } } } },
} satisfies Prisma.SupportTicketSelect;

type SummaryRow = Prisma.SupportTicketGetPayload<{ select: typeof summarySelect }>;
type AdminRow = Prisma.SupportTicketGetPayload<{ select: typeof adminSelect }>;
type MessagesRow = Prisma.SupportTicketGetPayload<{ select: typeof messagesSelect }>;

function toSummary(t: SummaryRow): SupportTicket {
  return {
    id: t.id,
    subject: t.subject,
    status: t.status,
    bookingId: t.bookingId,
    bookingTitle: t.booking?.schedule?.title ?? null,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

function toAdmin(t: AdminRow): AdminSupportTicket {
  return { ...toSummary(t), customer: t.user, assignedToName: t.assignedTo?.fullName ?? null, venueName: t.booking?.venue.name ?? null };
}

const messages = (t: MessagesRow) => t.messages.map((m) => ({ id: m.id, fromSupport: m.fromSupport, body: m.body, createdAt: m.createdAt.toISOString() }));

const ticketNotFound = () => new AppException(404, ErrorCode.SUPPORT_TICKET_NOT_FOUND, 'Support ticket not found');
const ticketClosed = () => new AppException(409, ErrorCode.SUPPORT_TICKET_CLOSED, 'This ticket is closed. Open a new one if you still need help.');
const ACTIVE: SupportTicketStatus[] = [SupportTicketStatus.OPEN, SupportTicketStatus.IN_PROGRESS];

/** Customer questions and the super admin support queue. Customers only ever reach their own tickets. */
@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  // ───────────── Customer ─────────────

  async create(userId: string, input: CreateSupportTicketInput): Promise<SupportTicketDetail> {
    if (input.bookingId) {
      const own = await this.prisma.booking.count({ where: { id: input.bookingId, userId, deletedAt: null } });
      if (own === 0) throw new AppException(404, ErrorCode.BOOKING_NOT_FOUND, 'Booking not found');
    }
    const ticket = await this.prisma.supportTicket.create({
      data: { userId, subject: input.subject, body: input.body, bookingId: input.bookingId ?? null },
      select: { id: true },
    });
    return this.getMine(userId, ticket.id);
  }

  async listMine(userId: string, query: ListSupportTicketsQuery): Promise<Page<SupportTicket>> {
    const rows = await this.prisma.supportTicket.findMany({
      where: { userId, id: query.cursor ? { lt: query.cursor } : undefined },
      orderBy: { id: 'desc' },
      take: pageTake(query.limit),
      select: summarySelect,
    });
    return toPage(rows, query.limit, toSummary);
  }

  async getMine(userId: string, ticketId: string): Promise<SupportTicketDetail> {
    const t = await this.prisma.supportTicket.findFirst({ where: { id: ticketId, userId }, select: { ...summarySelect, ...messagesSelect } });
    if (!t) throw ticketNotFound();
    return { ...toSummary(t), body: t.body, messages: messages(t) };
  }

  /** A customer reply reopens a resolved ticket; a closed one stays closed. */
  async replyMine(userId: string, ticketId: string, input: SupportReplyInput): Promise<SupportTicketDetail> {
    const t = await this.prisma.supportTicket.findFirst({ where: { id: ticketId, userId }, select: { status: true } });
    if (!t) throw ticketNotFound();
    if (t.status === SupportTicketStatus.CLOSED) throw ticketClosed();
    await this.prisma.$transaction([
      this.prisma.supportTicketMessage.create({ data: { ticketId, authorId: userId, fromSupport: false, body: input.body } }),
      this.prisma.supportTicket.update({
        where: { id: ticketId },
        data: { status: t.status === SupportTicketStatus.RESOLVED ? SupportTicketStatus.OPEN : t.status },
      }),
    ]);
    return this.getMine(userId, ticketId);
  }

  // ───────────── Super admin ─────────────

  /** Without a status: the active queue, oldest first. With one: newest first. */
  async list(query: AdminListSupportTicketsQuery): Promise<Page<AdminSupportTicket>> {
    const queue = !query.status;
    const rows = await this.prisma.supportTicket.findMany({
      where: {
        status: queue ? { in: ACTIVE } : query.status,
        id: query.cursor ? (queue ? { gt: query.cursor } : { lt: query.cursor }) : undefined,
      },
      orderBy: { id: queue ? 'asc' : 'desc' },
      take: pageTake(query.limit),
      select: adminSelect,
    });
    return toPage(rows, query.limit, toAdmin);
  }

  async get(ticketId: string): Promise<AdminSupportTicketDetail> {
    const t = await this.prisma.supportTicket.findUnique({ where: { id: ticketId }, select: { ...adminSelect, ...messagesSelect } });
    if (!t) throw ticketNotFound();
    const authors = t.messages.map((m) => m.author.fullName);
    return { ...toAdmin(t), body: t.body, messages: messages(t).map((m, i) => ({ ...m, authorName: authors[i]! })) };
  }

  /** Takes the ticket: assigned to the acting super admin and in progress. */
  async assign(actorId: string, ticketId: string): Promise<AdminSupportTicketDetail> {
    const t = await this.status(ticketId);
    if (t === SupportTicketStatus.CLOSED) throw ticketClosed();
    await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: { assignedToId: actorId, status: t === SupportTicketStatus.OPEN ? SupportTicketStatus.IN_PROGRESS : t },
    });
    return this.get(ticketId);
  }

  /** Replies (and optionally resolves); the customer gets an in-app notification and push. */
  async reply(actorId: string, ticketId: string, input: SupportReplyInput): Promise<AdminSupportTicketDetail> {
    const t = await this.prisma.supportTicket.findUnique({ where: { id: ticketId }, select: { status: true, userId: true, subject: true, assignedToId: true } });
    if (!t) throw ticketNotFound();
    if (t.status === SupportTicketStatus.CLOSED) throw ticketClosed();
    const status = input.resolve ? SupportTicketStatus.RESOLVED : SupportTicketStatus.IN_PROGRESS;
    await this.prisma.$transaction([
      this.prisma.supportTicketMessage.create({ data: { ticketId, authorId: actorId, fromSupport: true, body: input.body } }),
      this.prisma.supportTicket.update({ where: { id: ticketId }, data: { status, assignedToId: t.assignedToId ?? actorId } }),
    ]);
    await this.notifications.notify([t.userId], {
      type: 'SYSTEM',
      title: input.resolve ? 'Your support request is resolved' : 'Support replied',
      body: t.subject,
      data: { screen: 'support', ticketId },
    });
    return this.get(ticketId);
  }

  async setStatus(ticketId: string, status: SupportTicketStatus): Promise<AdminSupportTicketDetail> {
    await this.status(ticketId);
    await this.prisma.supportTicket.update({ where: { id: ticketId }, data: { status } });
    return this.get(ticketId);
  }

  private async status(ticketId: string): Promise<SupportTicketStatus> {
    const t = await this.prisma.supportTicket.findUnique({ where: { id: ticketId }, select: { status: true } });
    if (!t) throw ticketNotFound();
    return t.status;
  }
}
