import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';
import { TicketSignerService } from './ticket-signer.service';

const BOOKING = '01936b2c-0000-7000-8000-000000000001';
const signer = (keys: string[] | undefined) =>
  new TicketSignerService({ get: () => keys } as unknown as ConfigService<Env, true>);

describe('TicketSignerService', () => {
  const A = `a1:${'x'.repeat(40)}`;
  const B = `b2:${'y'.repeat(40)}`;

  it('signs with the first key and verifies its own tokens', () => {
    const s = signer([A, B]);
    const token = s.sign(BOOKING);
    expect(token.startsWith('v1.a1.')).toBe(true);
    expect(s.verify(token)).toBe(BOOKING);
    expect(s.sign(BOOKING)).not.toBe(token); // fresh nonce each time
  });

  it('keeps verifying tickets signed with an older key after rotation', () => {
    const old = signer([B]).sign(BOOKING);
    expect(signer([A, B]).verify(old)).toBe(BOOKING);
    expect(signer([A]).verify(old)).toBeNull(); // dropped key: no longer valid
  });

  it('rejects edited or malformed tokens', () => {
    const s = signer([A]);
    const parts = s.sign(BOOKING).split('.');
    const edited = [parts[0], parts[1], '01936b2c-0000-7000-8000-000000000002', parts[3], parts[4]].join('.');
    for (const bad of [edited, parts.slice(0, 4).join('.'), `v2.${parts.slice(1).join('.')}`, '', 'a.b.c.d.e']) {
      expect(s.verify(bad)).toBeNull();
    }
  });
});
