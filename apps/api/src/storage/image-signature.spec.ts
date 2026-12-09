import { IMAGE_SAMPLES } from '../../test/fixtures/images';
import { detectImageType } from './image-signature';

describe('detectImageType', () => {
  it.each(Object.entries(IMAGE_SAMPLES))('detects %s', (type, bytes) => {
    expect(detectImageType(bytes)).toBe(type);
  });

  it('rejects other content, including a PDF or HTML renamed to .png', () => {
    expect(detectImageType(Buffer.from('%PDF-1.7 ....'))).toBeNull();
    expect(detectImageType(Buffer.from('<html><script>'))).toBeNull();
    expect(detectImageType(Buffer.from('RIFF\0\0\0\0WAVE'))).toBeNull();
    expect(detectImageType(Buffer.alloc(0))).toBeNull();
  });
});
