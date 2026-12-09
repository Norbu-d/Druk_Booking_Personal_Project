import { ErrorCode } from '@druk/shared';
import { AppException } from '../common/exceptions/app.exception';

export interface StoredObject {
  sizeBytes: number;
  contentType: string | undefined;
}

export interface PresignedUpload {
  url: string;
  /** Headers the client must send with the PUT, unchanged (they are part of the signature). */
  headers: Record<string, string>;
}

/**
 * Private object storage for uploaded files. Clients upload and download directly with short-lived presigned URLs;
 * the API never streams file bodies (docs/security.md). Implementations: S3 (any S3-compatible provider),
 * in-memory (tests), disabled (no bucket configured).
 */
export abstract class StorageService {
  abstract readonly configured: boolean;
  /** URL for a single PUT of exactly this content type and size. */
  abstract presignPut(key: string, contentType: string, sizeBytes: number, expiresInSeconds: number): Promise<PresignedUpload>;
  abstract presignGet(key: string, expiresInSeconds: number): Promise<string>;
  /** null when the object does not exist. */
  abstract head(key: string): Promise<StoredObject | null>;
  /** The first `bytes` bytes, for content sniffing. */
  abstract readStart(key: string, bytes: number): Promise<Buffer>;
  abstract delete(keys: string[]): Promise<void>;
}

const unavailable = () => new AppException(503, ErrorCode.STORAGE_UNAVAILABLE, 'File uploads are not available right now');

/** Used when no bucket is configured: everything that needs storage answers 503; deletes are no-ops. */
export class DisabledStorageService extends StorageService {
  readonly configured = false;
  presignPut(): Promise<PresignedUpload> {
    return Promise.reject(unavailable());
  }
  presignGet(): Promise<string> {
    return Promise.reject(unavailable());
  }
  head(): Promise<StoredObject | null> {
    return Promise.reject(unavailable());
  }
  readStart(): Promise<Buffer> {
    return Promise.reject(unavailable());
  }
  delete(): Promise<void> {
    return Promise.resolve();
  }
}

/** Test double: tests "upload" with put() instead of an HTTP PUT to the presigned URL. */
export class MemoryStorageService extends StorageService {
  readonly configured = true;
  private readonly objects = new Map<string, { body: Buffer; contentType: string }>();

  put(key: string, body: Buffer, contentType: string): void {
    this.objects.set(key, { body, contentType });
  }
  has(key: string): boolean {
    return this.objects.has(key);
  }
  presignPut(key: string, contentType: string, sizeBytes: number): Promise<PresignedUpload> {
    return Promise.resolve({
      url: `https://storage.test/${key}?op=put`,
      headers: { 'Content-Type': contentType, 'Content-Length': String(sizeBytes) },
    });
  }
  presignGet(key: string): Promise<string> {
    return Promise.resolve(`https://storage.test/${key}?op=get`);
  }
  head(key: string): Promise<StoredObject | null> {
    const o = this.objects.get(key);
    return Promise.resolve(o ? { sizeBytes: o.body.length, contentType: o.contentType } : null);
  }
  readStart(key: string, bytes: number): Promise<Buffer> {
    return Promise.resolve(this.objects.get(key)?.body.subarray(0, bytes) ?? Buffer.alloc(0));
  }
  delete(keys: string[]): Promise<void> {
    for (const k of keys) this.objects.delete(k);
    return Promise.resolve();
  }
}
