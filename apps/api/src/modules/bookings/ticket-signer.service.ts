import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';

const VERSION = 'v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Signs QR ticket tokens: v1.<kid>.<bookingId>.<nonce>.<hmac>. The signature stops forged or edited tickets before
 * any database lookup; the database (unique qr_token, used-once update) stops replays.
 */
@Injectable()
export class TicketSignerService {
  private readonly keys = new Map<string, Buffer>();
  private readonly activeKid: string;

  constructor(config: ConfigService<Env, true>) {
    const entries = config.get('QR_SIGNING_KEYS', { infer: true });
    if (entries?.length) {
      for (const entry of entries) {
        const at = entry.indexOf(':');
        this.keys.set(entry.slice(0, at), Buffer.from(entry.slice(at + 1), 'utf8'));
      }
      this.activeKid = entries[0]!.slice(0, entries[0]!.indexOf(':'));
    } else {
      new Logger(TicketSignerService.name).warn('QR_SIGNING_KEYS unset: using a random key (tickets stop verifying on restart)');
      this.activeKid = 'dev';
      this.keys.set('dev', randomBytes(32));
    }
  }

  sign(bookingId: string): string {
    const body = `${VERSION}.${this.activeKid}.${bookingId}.${randomBytes(16).toString('base64url')}`;
    return `${body}.${this.mac(this.keys.get(this.activeKid)!, body)}`;
  }

  /** The booking id of a genuine token, or null for anything forged, malformed or signed with an unknown key. */
  verify(token: string): string | null {
    const parts = token.split('.');
    if (parts.length !== 5) return null;
    const [version, kid = '', bookingId = '', nonce = '', sig = ''] = parts;
    const key = this.keys.get(kid);
    if (version !== VERSION || !key || !UUID.test(bookingId) || nonce.length < 16) return null;
    const expected = Buffer.from(this.mac(key, parts.slice(0, 4).join('.')));
    const given = Buffer.from(sig);
    return given.length === expected.length && timingSafeEqual(given, expected) ? bookingId : null;
  }

  private mac(key: Buffer, body: string): string {
    return createHmac('sha256', key).update(body).digest('base64url');
  }
}
