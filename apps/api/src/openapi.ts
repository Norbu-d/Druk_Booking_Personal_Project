import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { PUBLIC_EXTENSION } from './common/decorators/public.decorator';
import { ErrorResponseDto } from './common/dto/responses';

const METHODS = ['get', 'put', 'post', 'delete', 'patch', 'options', 'head', 'trace'] as const;

/**
 * The OpenAPI document, built from controllers and the shared Zod schemas. Every operation requires a bearer token
 * unless it is @Public(). Written to packages/shared/openapi.json (pnpm api:generate), which generates the typed client.
 */
export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Druk Booking API')
    .setDescription('Errors: {statusCode, message, errorCode, requestId}. Lists: cursor pagination. Times: UTC ISO 8601.')
    .setVersion('1')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'bearer')
    .addSecurityRequirements('bearer')
    .build();
  const doc = cleanupOpenApiDoc(SwaggerModule.createDocument(app, config, { extraModels: [ErrorResponseDto] }));
  const errorResponse = {
    description: 'Error: {statusCode, message, errorCode, requestId}',
    content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponseDto' } } },
  };

  for (const item of Object.values(doc.paths)) {
    for (const method of METHODS) {
      const op = item[method] as (Record<string, unknown> & { security?: unknown; responses: object }) | undefined;
      if (!op) continue;
      if (op[PUBLIC_EXTENSION]) op.security = [];
      (op.responses as Record<string, unknown>).default = errorResponse;
      delete op[PUBLIC_EXTENSION];
    }
  }
  return doc;
}
