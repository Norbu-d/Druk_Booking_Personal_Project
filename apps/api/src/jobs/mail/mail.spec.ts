import type { ConfigService } from '@nestjs/config';
import { UnrecoverableError } from 'bullmq';
import { MailService } from '../../modules/mail/mail.service';
import { ResendClient } from './resend.client';
import { renderMail } from './templates';

const config = (values: Record<string, unknown>) => ({ get: (k: string) => values[k] }) as unknown as ConfigService<never, true>;
const rendered = { subject: 's', text: 't', html: '<p>h</p>' };

describe('renderMail', () => {
  it('escapes the link in HTML and keeps it raw in text', () => {
    const link = 'https://x.bt/verify-email?token=a"><script>';
    const mail = renderMail({ to: 'a@b.bt', template: 'verify-email', link });
    expect(mail.text).toContain(link);
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&quot;&gt;&lt;script&gt;');
  });

  it('renders every template with a subject', () => {
    const templates = [
      'verify-email',
      'reset-password',
      'account-exists',
      'venue-submitted',
      'venue-approved',
      'venue-rejected',
      'venue-suspended',
      'venue-reinstated',
      'subscription-due',
      'subscription-past-due',
    ] as const;
    for (const template of templates) {
      expect(renderMail({ to: 'a@b.bt', template, link: 'https://x.bt/l', venueName: 'V', reason: 'R' }).subject.length).toBeGreaterThan(0);
    }
  });

  it('escapes owner-supplied venue names and admin reasons in HTML', () => {
    const mail = renderMail({ to: 'a@b.bt', template: 'venue-rejected', venueName: '<img src=x onerror=alert(1)>', reason: '<b>blurry</b>' });
    expect(mail.html).not.toContain('<img');
    expect(mail.html).not.toContain('<b>');
    expect(mail.text).toContain('Reason: <b>blurry</b>');
    expect(mail.html).not.toContain('did not request this');
  });
});

describe('ResendClient', () => {
  const client = new ResendClient(config({ RESEND_API_KEY: 're_test', MAIL_FROM: 'Druk <no-reply@x.bt>' }));
  afterEach(() => jest.restoreAllMocks());

  it('sends with bearer auth and an idempotency key', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    await client.send('a@b.bt', rendered, 'mail-1');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    const headers = init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer re_test');
    expect(headers['Idempotency-Key']).toBe('mail-1');
    expect(JSON.parse(init?.body as string)).toMatchObject({ from: 'Druk <no-reply@x.bt>', to: ['a@b.bt'] });
  });

  it('retries 429 and 5xx, gives up on other 4xx', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 503 }));
    await expect(client.send('a@b.bt', rendered, 'k')).rejects.not.toBeInstanceOf(UnrecoverableError);
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 429 }));
    await expect(client.send('a@b.bt', rendered, 'k')).rejects.not.toBeInstanceOf(UnrecoverableError);
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 422 }));
    await expect(client.send('a@b.bt', rendered, 'k')).rejects.toBeInstanceOf(UnrecoverableError);
  });
});

describe('MailService routing', () => {
  const mail = { to: 'a@b.bt', template: 'verify-email' as const, link: 'https://x.bt/l' };

  it('queues when a Resend key and queue exist', async () => {
    const queue = { add: jest.fn() };
    const svc = new MailService(config({ NODE_ENV: 'production', RESEND_API_KEY: 're_x' }), queue as never);
    await svc.send(mail);
    expect(queue.add).toHaveBeenCalledWith('verify-email', mail);
  });

  it('does not queue without a key (production drops, never throws)', async () => {
    const queue = { add: jest.fn() };
    const svc = new MailService(config({ NODE_ENV: 'production' }), queue as never);
    await expect(svc.send(mail)).resolves.toBeUndefined();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('keeps an outbox under test', async () => {
    const svc = new MailService(config({ NODE_ENV: 'test', RESEND_API_KEY: 're_x' }), { add: jest.fn() } as never);
    await svc.send(mail);
    expect(svc.outbox).toEqual([mail]);
  });
});
