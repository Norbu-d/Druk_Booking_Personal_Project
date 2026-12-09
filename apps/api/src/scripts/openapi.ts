/**
 * Writes the OpenAPI document to packages/shared/openapi.json (input for the typed client in packages/shared).
 * Run from the repo root: pnpm api:generate. Boots the app in test mode: no database, Redis or queues are contacted.
 */
import './openapi-env';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { API_PREFIX } from '../app.setup';
import { buildOpenApiDocument } from '../openapi';

/** Same path from src/scripts and dist/scripts. */
export const OPENAPI_JSON_PATH = path.resolve(__dirname, '../../../../packages/shared/openapi.json');

/** Deterministic JSON text of the current API description. */
export async function generateOpenApiJson(): Promise<string> {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix(API_PREFIX);
  try {
    return `${JSON.stringify(buildOpenApiDocument(app), null, 2)}\n`;
  } finally {
    await app.close();
  }
}

async function main(): Promise<void> {
  writeFileSync(OPENAPI_JSON_PATH, await generateOpenApiJson());
  process.stdout.write(`Wrote ${path.relative(process.cwd(), OPENAPI_JSON_PATH)}\n`);
}

if (require.main === module) {
  main().catch((e: unknown) => {
    process.stderr.write(`${e instanceof Error ? e.stack : String(e)}\n`);
    process.exit(1);
  });
}
