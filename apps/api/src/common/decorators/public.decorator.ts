import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiExtension } from '@nestjs/swagger';

export const IS_PUBLIC_KEY = 'isPublic';
/** OpenAPI marker read by buildOpenApiDocument: public operations get `security: []`. */
export const PUBLIC_EXTENSION = 'x-public';

/** Marks a route (or controller) as reachable without a JWT. JwtAuthGuard honours this; everything else is protected. */
export const Public = () => applyDecorators(SetMetadata(IS_PUBLIC_KEY, true), ApiExtension(PUBLIC_EXTENSION, true));
