import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema';
import { S3StorageService } from './s3-storage.service';
import { DisabledStorageService, MemoryStorageService, StorageService } from './storage.service';

@Global()
@Module({
  providers: [
    {
      provide: StorageService,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): StorageService => {
        if (config.get('NODE_ENV', { infer: true }) === 'test') return new MemoryStorageService();
        const bucket = config.get('S3_BUCKET', { infer: true });
        if (!bucket) {
          new Logger('StorageModule').warn('S3_BUCKET not set: venue document uploads are disabled (503)');
          return new DisabledStorageService();
        }
        return new S3StorageService(bucket, {
          S3_REGION: config.get('S3_REGION', { infer: true }),
          S3_ENDPOINT: config.get('S3_ENDPOINT', { infer: true }),
          S3_FORCE_PATH_STYLE: config.get('S3_FORCE_PATH_STYLE', { infer: true }),
          S3_ACCESS_KEY_ID: config.get('S3_ACCESS_KEY_ID', { infer: true }),
          S3_SECRET_ACCESS_KEY: config.get('S3_SECRET_ACCESS_KEY', { infer: true }),
        });
      },
    },
  ],
  exports: [StorageService],
})
export class StorageModule {}
