import { readFileSync } from 'node:fs';
import { generateOpenApiJson, OPENAPI_JSON_PATH } from './scripts/openapi';

describe('OpenAPI document', () => {
  it('packages/shared/openapi.json is up to date (run `pnpm api:generate` at the repo root if this fails)', async () => {
    expect(readFileSync(OPENAPI_JSON_PATH, 'utf8')).toBe(await generateOpenApiJson());
  });
});
