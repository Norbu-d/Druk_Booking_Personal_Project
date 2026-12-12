import { subscribeSeats } from './seatSocket';

type Handler = (...args: unknown[]) => void;

function fakeSocket(ack: { ok: boolean } | Error) {
  const on = new Map<string, Handler>();
  const managerOn = new Map<string, Handler>();
  const emitted: unknown[][] = [];
  const socket = {
    on: (event: string, h: Handler) => on.set(event, h),
    io: { on: (event: string, h: Handler) => managerOn.set(event, h) },
    timeout: () => ({
      emit: (event: string, body: unknown, cb: (err: Error | null, a?: { ok: boolean }) => void) => {
        emitted.push([event, body]);
        if (ack instanceof Error) cb(ack);
        else cb(null, ack);
      },
    }),
    removeAllListeners: jest.fn(),
    disconnect: jest.fn(),
  };
  const connect = jest.fn(() => socket);
  return { socket, connect, fire: (event: string, ...args: unknown[]) => on.get(event)?.(...args), fireManager: (e: string) => managerOn.get(e)?.(), emitted };
}

const handlers = () => ({ onJoined: jest.fn(), onUpdate: jest.fn(), onUnavailable: jest.fn() });
const SCHEDULE = '01936b2c-0000-7000-8000-0000000000c1';

describe('subscribeSeats', () => {
  it('joins the schedule room on every connect and passes valid updates on', () => {
    const f = fakeSocket({ ok: true });
    const h = handlers();
    const stop = subscribeSeats(SCHEDULE, h, f.connect as never);
    expect(f.connect).toHaveBeenCalledWith(expect.stringMatching(/\/seats$/), expect.objectContaining({ transports: ['websocket'] }));
    f.fire('connect');
    expect(f.emitted).toEqual([['join', { scheduleId: SCHEDULE }]]);
    expect(h.onJoined).toHaveBeenCalledTimes(1);

    f.fire('seats', { scheduleId: SCHEDULE, seats: [{ seatId: '01936b2c-0000-7000-8000-0000000000d1', state: 'BOOKED' }] });
    f.fire('seats', { scheduleId: 'nope' });
    expect(h.onUpdate).toHaveBeenCalledTimes(1);

    f.fire('disconnect');
    expect(h.onUnavailable).toHaveBeenCalledTimes(1);
    f.fire('connect');
    expect(h.onJoined).toHaveBeenCalledTimes(2);

    stop();
    expect(f.socket.disconnect).toHaveBeenCalled();
  });

  it('falls back to polling when the server refuses or does not answer', () => {
    for (const ack of [{ ok: false }, new Error('timeout')]) {
      const f = fakeSocket(ack);
      const h = handlers();
      subscribeSeats(SCHEDULE, h, f.connect as never);
      f.fire('connect');
      expect(h.onJoined).not.toHaveBeenCalled();
      expect(h.onUnavailable).toHaveBeenCalledTimes(1);
    }
    const f = fakeSocket({ ok: true });
    const h = handlers();
    subscribeSeats(SCHEDULE, h, f.connect as never);
    f.fireManager('reconnect_failed');
    expect(h.onUnavailable).toHaveBeenCalledTimes(1);
  });
});
