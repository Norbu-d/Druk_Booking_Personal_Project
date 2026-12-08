import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const REQUEST_ID_HEADER = 'x-request-id';

/** Client-supplied ids are kept only if short and plain, so they cannot inject into logs. */
const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * pino-http genReqId hook: reuse a safe incoming X-Request-Id (lets mobile/admin correlate) or mint a UUID.
 * The id is echoed in the response header and lands on req.id, which the error filter returns as requestId.
 */
export function genRequestId(req: IncomingMessage, res: ServerResponse): string {
  const incoming = req.headers[REQUEST_ID_HEADER];
  const id = typeof incoming === 'string' && SAFE_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader(REQUEST_ID_HEADER, id);
  return id;
}
