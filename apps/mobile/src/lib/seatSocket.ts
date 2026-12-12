import { SEAT_SOCKET, type SeatUpdate, seatUpdateSchema } from '@druk/shared';
import { io, type Socket } from 'socket.io-client';
import { API_URL } from './api';

export interface SeatSubscription {
  /** Joined the schedule room: fetch the seat map once now; later changes arrive as updates. */
  onJoined: () => void;
  onUpdate: (update: SeatUpdate) => void;
  /** Live updates are not available (server said no, or the socket failed): poll instead. */
  onUnavailable: () => void;
}

/** Live seat states for one schedule over Socket.io (/seats). Returns the cleanup for the screen's effect. */
export function subscribeSeats(scheduleId: string, handlers: SeatSubscription, connect: typeof io = io): () => void {
  const socket: Socket = connect(`${API_URL}${SEAT_SOCKET.namespace}`, { transports: ['websocket'], reconnectionAttempts: 5 });
  let live = false;

  socket.on('connect', () => {
    // Re-join after every reconnect: the server forgets rooms with the old connection.
    socket.timeout(5_000).emit(SEAT_SOCKET.join, { scheduleId }, (err: Error | null, ack?: { ok: boolean }) => {
      live = !err && !!ack?.ok;
      if (live) handlers.onJoined();
      else handlers.onUnavailable();
    });
  });
  socket.on(SEAT_SOCKET.update, (payload: unknown) => {
    const parsed = seatUpdateSchema.safeParse(payload);
    if (parsed.success) handlers.onUpdate(parsed.data);
  });
  socket.on('disconnect', () => {
    if (live) handlers.onUnavailable();
    live = false;
  });
  socket.io.on('reconnect_failed', () => handlers.onUnavailable());

  return () => {
    socket.removeAllListeners();
    socket.disconnect();
  };
}
