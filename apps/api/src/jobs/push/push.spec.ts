import type { ConfigService } from '@nestjs/config';
import { type Job, UnrecoverableError } from 'bullmq';
import type { PrismaService } from '../../prisma/prisma.service';
import { EXPO_PUSH_URL, type ExpoMessage, ExpoPushClient, type ExpoTicket } from './expo-push.client';
import { type PushJob, PushProcessor } from './push.processor';

const config = (values: Record<string, unknown>) => ({ get: (k: string) => values[k] }) as unknown as ConfigService<never, true>;
const msg: ExpoMessage = { to: 'ExponentPushToken[aaaaaaaaaaaa]', title: 't', body: 'b' };

describe('ExpoPushClient', () => {
  afterEach(() => jest.restoreAllMocks());

  it('posts JSON, adds the access token only when configured, returns tickets', async () => {
    const tickets = [{ status: 'ok', id: 'x' }];
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ data: tickets }), { status: 200 }));
    expect(await new ExpoPushClient(config({ EXPO_ACCESS_TOKEN: 'secret-token-123' })).send([msg])).toEqual(tickets);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(EXPO_PUSH_URL);
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer secret-token-123');

    fetchMock.mockResolvedValue(new Response(JSON.stringify({ data: tickets }), { status: 200 }));
    await new ExpoPushClient(config({})).send([msg]);
    expect((fetchMock.mock.calls[1]![1]?.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('retries 429 and 5xx, gives up on other 4xx and on oversized batches', async () => {
    const client = new ExpoPushClient(config({}));
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 503 }));
    await expect(client.send([msg])).rejects.not.toBeInstanceOf(UnrecoverableError);
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 429 }));
    await expect(client.send([msg])).rejects.not.toBeInstanceOf(UnrecoverableError);
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 400 }));
    await expect(client.send([msg])).rejects.toBeInstanceOf(UnrecoverableError);
    await expect(client.send(Array.from({ length: 101 }, () => msg))).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it('sends nothing for an empty list', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    expect(await new ExpoPushClient(config({})).send([])).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('PushProcessor', () => {
  const job = (data: PushJob) => ({ id: '1', data }) as Job<PushJob>;

  function setup(tokenCount: number, ticketFor: (to: string) => ExpoTicket) {
    const tokens = Array.from({ length: tokenCount }, (_, i) => ({ expoToken: `ExponentPushToken[t${i}]` }));
    const prisma = {
      pushToken: { findMany: jest.fn().mockResolvedValue(tokens), deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    };
    const expo = { send: jest.fn(async (batch: ExpoMessage[]) => batch.map((m) => ticketFor(m.to))) };
    const processor = new PushProcessor(prisma as unknown as PrismaService, expo as unknown as ExpoPushClient);
    return { prisma, expo, processor };
  }

  it('batches by 100 and deletes tokens Expo reports as DeviceNotRegistered', async () => {
    const { prisma, expo, processor } = setup(205, (to) =>
      to === 'ExponentPushToken[t7]'
        ? { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } }
        : { status: 'ok', id: to },
    );
    await processor.process(job({ userIds: ['u1'], title: 'Hi', body: 'There', data: { screen: 'x' } }));
    expect(expo.send.mock.calls.map((c) => c[0].length)).toEqual([100, 100, 5]);
    expect(expo.send.mock.calls[0]![0][0]).toMatchObject({ title: 'Hi', body: 'There', data: { screen: 'x' }, sound: 'default' });
    expect(prisma.pushToken.deleteMany).toHaveBeenCalledWith({ where: { expoToken: { in: ['ExponentPushToken[t7]'] } } });
  });

  it('does nothing when the users have no devices', async () => {
    const { prisma, expo, processor } = setup(0, () => ({ status: 'ok', id: 'x' }));
    await processor.process(job({ userIds: ['u1'], title: 'Hi', body: 'There' }));
    expect(expo.send).not.toHaveBeenCalled();
    expect(prisma.pushToken.deleteMany).not.toHaveBeenCalled();
  });

  it('keeps tokens on other errors (e.g. rate limits per device)', async () => {
    const { prisma, processor } = setup(2, () => ({ status: 'error', message: 'slow down', details: { error: 'MessageRateExceeded' } }));
    await processor.process(job({ userIds: ['u1'], title: 'Hi', body: 'There' }));
    expect(prisma.pushToken.deleteMany).not.toHaveBeenCalled();
  });
});
