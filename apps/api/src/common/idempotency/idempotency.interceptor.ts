import { createHash } from 'node:crypto';
import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ErrorCode, IDEMPOTENCY_HEADER } from '@druk/shared';
import type { Request, Response } from 'express';
import { catchError, from, mergeMap, type Observable, of, throwError } from 'rxjs';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { isUniqueViolation } from '../db-errors';
import { AppException } from '../exceptions/app.exception';

const KEY_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;
const TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Idempotency-Key handling (docs/api.md): the first request with a key runs and its answer is stored; a retry with
 * the same key and same request gets the stored answer (header Idempotent-Replayed: true) without running again.
 * Same key + different request = 422; a retry while the first is still running = 409. Failed requests store
 * nothing, so the client may retry them with the same key. Keys are per user and endpoint, kept 24 hours.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const key = req.headers[IDEMPOTENCY_HEADER.toLowerCase()];
    if (typeof key !== 'string' || !KEY_PATTERN.test(key)) {
      throw new AppException(400, ErrorCode.IDEMPOTENCY_KEY_REQUIRED, `${IDEMPOTENCY_HEADER} header required (8-128 letters, digits, - or _)`);
    }
    const userId = req.user?.userId;
    if (!userId) throw new AppException(401, ErrorCode.UNAUTHENTICATED, 'Authentication required');

    const endpoint = `${req.method} ${(req.route as { path?: string } | undefined)?.path ?? req.path}`.slice(0, 128);
    const requestHash = createHash('sha256').update(JSON.stringify({ params: req.params, body: req.body ?? null })).digest('hex');
    const status = this.reflector.get<number | undefined>(HTTP_CODE_METADATA, context.getHandler()) ?? (req.method === 'POST' ? 201 : 200);

    const claimed = await this.claim(userId, endpoint, key, requestHash);
    if ('replay' in claimed) {
      res.status(claimed.replay.status);
      res.setHeader('Idempotent-Replayed', 'true');
      return of(claimed.replay.body);
    }

    return next.handle().pipe(
      mergeMap((body) =>
        from(
          this.prisma.idempotencyKey.update({
            where: { id: claimed.id },
            data: { responseStatus: status, responseSnapshot: body === undefined ? Prisma.JsonNull : (body as Prisma.InputJsonValue) },
          }),
        ).pipe(mergeMap(() => of(body))),
      ),
      catchError((err: unknown) => from(this.prisma.idempotencyKey.deleteMany({ where: { id: claimed.id } })).pipe(mergeMap(() => throwError(() => err)))),
    );
  }

  private async claim(
    userId: string,
    endpoint: string,
    key: string,
    requestHash: string,
    retry = true,
  ): Promise<{ id: string } | { replay: { status: number; body: unknown } }> {
    try {
      const row = await this.prisma.idempotencyKey.create({
        data: { userId, endpoint, key, requestHash, expiresAt: new Date(Date.now() + TTL_MS) },
        select: { id: true },
      });
      return row;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
    const row = await this.prisma.idempotencyKey.findUnique({ where: { userId_endpoint_key: { userId, endpoint, key } } });
    if (!row || row.expiresAt <= new Date()) {
      if (row) await this.prisma.idempotencyKey.deleteMany({ where: { id: row.id, expiresAt: { lte: new Date() } } });
      if (retry) return this.claim(userId, endpoint, key, requestHash, false);
      throw inProgress();
    }
    if (row.requestHash !== requestHash) {
      throw new AppException(422, ErrorCode.IDEMPOTENCY_KEY_REUSED, `This ${IDEMPOTENCY_HEADER} was used for a different request`);
    }
    if (row.responseStatus === null) throw inProgress();
    return { replay: { status: row.responseStatus, body: row.responseSnapshot } };
  }
}

const inProgress = () => new AppException(409, ErrorCode.IDEMPOTENCY_IN_PROGRESS, 'The first request with this key is still running');
