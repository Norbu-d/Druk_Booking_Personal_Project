import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UnrecoverableError } from 'bullmq';
import type { Env } from '../../config/env.schema';

export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
/** Expo accepts at most 100 messages per request. */
export const EXPO_BATCH_SIZE = 100;

export interface ExpoMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  sound?: 'default';
  channelId?: string;
}

export type ExpoTicket =
  | { status: 'ok'; id: string }
  | { status: 'error'; message: string; details?: { error?: string } };

/** Minimal Expo Push HTTP client (no SDK). Retryable failures throw Error; permanent ones throw UnrecoverableError. */
@Injectable()
export class ExpoPushClient {
  private readonly accessToken: string | undefined;

  constructor(config: ConfigService<Env, true>) {
    this.accessToken = config.get('EXPO_ACCESS_TOKEN', { infer: true });
  }

  /** One request, up to EXPO_BATCH_SIZE messages. Tickets come back in the same order as the messages. */
  async send(messages: ExpoMessage[]): Promise<ExpoTicket[]> {
    if (messages.length === 0) return [];
    if (messages.length > EXPO_BATCH_SIZE) throw new UnrecoverableError(`At most ${EXPO_BATCH_SIZE} messages per request`);
    const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' };
    if (this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const message = `Expo push responded ${res.status}`;
      if (res.status === 429 || res.status >= 500) throw new Error(message);
      throw new UnrecoverableError(message);
    }
    const body = (await res.json()) as { data?: ExpoTicket[] };
    return body.data ?? [];
  }
}
