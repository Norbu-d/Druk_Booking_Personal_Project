import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ErrorCode, roleSchema } from '@druk/shared';
import { z } from 'zod';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import type { Env } from '../../config/env.schema';

const ISSUER = 'druk-api';
const AUDIENCE = 'druk-clients';

const claimsSchema = z.object({ sub: z.uuid(), role: roleSchema, vid: z.uuid().nullable() });

/** Signs and verifies short-lived access JWTs (HS256). Claims: sub = userId, role, vid = venueId. */
@Injectable()
export class AccessTokenService {
  private readonly secret: string;
  readonly ttlSeconds: number;

  constructor(
    private readonly jwt: JwtService,
    config: ConfigService<Env, true>,
  ) {
    this.secret = config.get('JWT_ACCESS_SECRET', { infer: true });
    this.ttlSeconds = config.get('JWT_ACCESS_TTL_SECONDS', { infer: true });
  }

  sign(user: AuthUser): Promise<string> {
    return this.jwt.signAsync(
      { role: user.role, vid: user.venueId },
      { secret: this.secret, algorithm: 'HS256', expiresIn: this.ttlSeconds, issuer: ISSUER, audience: AUDIENCE, subject: user.userId },
    );
  }

  async verify(token: string): Promise<AuthUser> {
    try {
      const payload: unknown = await this.jwt.verifyAsync(token, {
        secret: this.secret,
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: AUDIENCE,
      });
      const claims = claimsSchema.parse(payload);
      return { userId: claims.sub, role: claims.role, venueId: claims.vid };
    } catch {
      throw new AppException(401, ErrorCode.UNAUTHENTICATED, 'Invalid or expired token');
    }
  }
}
