import { describe, expect, it } from 'vitest';
import { checkImageSize, formatBytes, mediaStoragePath, MAX_IMAGE_BYTES, sniffImageType } from './mediaFiles';

const bytes = (...b: (number | string)[]) => new Uint8Array(b.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [x])));

describe('sniffImageType', () => {
  it('recognises PNG, JPEG and WebP from their signatures', () => {
    expect(sniffImageType(bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a, 0, 0))).toBe('image/png');
    expect(sniffImageType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffImageType(bytes('RIFF', 1, 2, 3, 4, 'WEBPVP8 '))).toBe('image/webp');
  });
  it('refuses SVG, HTML and renamed files', () => {
    expect(sniffImageType(bytes('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull();
    expect(sniffImageType(bytes('<!doctype html>'))).toBeNull();
    expect(sniffImageType(bytes('GIF89a'))).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});

describe('checkImageSize', () => {
  it('accepts up to 5 MB', () => {
    expect(checkImageSize(MAX_IMAGE_BYTES)).toBeNull();
    expect(checkImageSize(MAX_IMAGE_BYTES + 1)).toMatch(/limit is 5 MB/);
    expect(checkImageSize(0)).toMatch(/empty/);
  });
});

describe('mediaStoragePath', () => {
  it('builds a safe key from date and id only', () => {
    const p = mediaStoragePath('image/jpeg', 'ABCDEF01-2345-6789-ABCD-EF0123456789', new Date('2026-03-09T10:00:00Z'));
    expect(p).toBe('2026/03/abcdef01-2345-6789-abcd-ef0123456789.jpg');
    expect(p).toMatch(/^[a-z0-9][a-z0-9/_.-]{2,199}$/);
  });
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(1.5 * 1024 * 1024)).toBe('1.5 MB');
  });
});
