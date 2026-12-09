import { Controller, Get, HttpStatus } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { HealthResponse } from '@druk/shared';
import { ZodResponse } from 'nestjs-zod';
import { HealthResponseDto } from '../common/dto/responses';
import { Public } from '../common/decorators/public.decorator';

/** Liveness probe for Railway/ECS. No auth, no rate limit, no dependency details or secrets. */
@Controller('health')
@Public()
@SkipThrottle()
export class HealthController {
  @Get()
  @ZodResponse({ status: HttpStatus.OK, type: HealthResponseDto })
  check(): HealthResponse {
    return { status: 'ok', uptimeSeconds: Math.floor(process.uptime()), timestamp: new Date().toISOString() };
  }
}
