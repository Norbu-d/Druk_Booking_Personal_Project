import type { UploadContentType } from '@druk/shared';

/** Bytes needed by detectImageType. */
export const SIGNATURE_BYTES = 12;

/**
 * The real type of an uploaded image from its magic bytes. The client-declared Content-Type is not trusted:
 * a file only counts as an image if its first bytes say so.
 */
export function detectImageType(head: Buffer): UploadContentType | null {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  if (head.length >= 8 && head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (head.length >= 12 && head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}
