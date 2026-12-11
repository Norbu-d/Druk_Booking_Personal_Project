import { Inject, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { SEAT_SOCKET, seatSocketJoinSchema, seatUpdateSchema } from '@druk/shared';
import type Redis from 'ioredis';
import type { Namespace, Socket } from 'socket.io';
import { REDIS } from '../../redis/redis.module';
import { SEAT_CHANNEL_PREFIX } from './seat-events.service';

const ROOM_PREFIX = 'schedule:';

/**
 * Live seat maps. Every API instance subscribes to Redis seats:* and forwards each change to its own sockets in
 * room schedule:<id>, so no Socket.io Redis adapter or sticky sessions are needed (websocket transport only).
 * Public data, so no auth; one schedule room per socket. The Redis subscription starts with the first join.
 */
@WebSocketGateway({ namespace: SEAT_SOCKET.namespace, transports: ['websocket'] })
export class SeatsGateway implements OnModuleDestroy {
  private readonly logger = new Logger(SeatsGateway.name);
  private subscriber?: Redis;
  private subscribing?: Promise<void>;

  @WebSocketServer() private readonly server!: Namespace;

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  @SubscribeMessage(SEAT_SOCKET.join)
  async join(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown): Promise<{ ok: boolean }> {
    const parsed = seatSocketJoinSchema.safeParse(body);
    if (!parsed.success) return { ok: false };
    try {
      await this.ensureSubscribed();
    } catch (e) {
      this.logger.warn({ err: e }, 'seat updates unavailable (Redis)');
      return { ok: false }; // the client falls back to polling the seat map
    }
    await this.leaveAll(socket);
    await socket.join(`${ROOM_PREFIX}${parsed.data.scheduleId}`);
    return { ok: true };
  }

  @SubscribeMessage(SEAT_SOCKET.leave)
  async leave(@ConnectedSocket() socket: Socket): Promise<{ ok: boolean }> {
    await this.leaveAll(socket);
    return { ok: true };
  }

  async onModuleDestroy(): Promise<void> {
    if (this.subscriber?.status === 'ready') await this.subscriber.quit();
    else this.subscriber?.disconnect();
  }

  private async leaveAll(socket: Socket): Promise<void> {
    for (const room of socket.rooms) if (room.startsWith(ROOM_PREFIX)) await socket.leave(room);
  }

  private ensureSubscribed(): Promise<void> {
    this.subscribing ??= (async () => {
      const sub = this.redis.duplicate();
      this.subscriber = sub;
      sub.on('pmessage', (_pattern: string, channel: string, message: string) => this.forward(channel, message));
      await sub.psubscribe(`${SEAT_CHANNEL_PREFIX}*`);
    })().catch((e: unknown) => {
      this.subscriber?.disconnect();
      this.subscriber = undefined;
      this.subscribing = undefined; // try again on the next join
      throw e;
    });
    return this.subscribing;
  }

  private forward(channel: string, message: string): void {
    try {
      const update = seatUpdateSchema.parse(JSON.parse(message));
      if (channel !== `${SEAT_CHANNEL_PREFIX}${update.scheduleId}`) return;
      this.server.to(`${ROOM_PREFIX}${update.scheduleId}`).emit(SEAT_SOCKET.update, update);
    } catch (e) {
      this.logger.warn({ err: e, channel }, 'dropped malformed seat event');
    }
  }
}
