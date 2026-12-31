import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  fetchSvgFromUrl,
  searchIconify,
  searchWikimediaSvgs,
  SvgFetchError,
  validatePublicSvgUrl,
} from './sources';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('validatePublicSvgUrl', () => {
  it('accepts valid HTTPS URLs', () => {
    const parsed = validatePublicSvgUrl('https://upload.wikimedia.org/a/b/cat.svg');
    expect(parsed.protocol).toBe('https:');
    expect(parsed.hostname).toBe('upload.wikimedia.org');
  });

  it('rejects empty, malformed, and non-HTTPS URLs', () => {
    expect(() => validatePublicSvgUrl('')).toThrow(SvgFetchError);
    expect(() => validatePublicSvgUrl('not-a-url')).toThrow(SvgFetchError);
    expect(() => validatePublicSvgUrl('http://example.com/icon.svg')).toThrow(
      /https/i,
    );
    expect(() => validatePublicSvgUrl('javascript:alert(1)')).toThrow(
      /https/i,
    );
    expect(() =>
      validatePublicSvgUrl('data:image/svg+xml,<svg></svg>'),
    ).toThrow(/https/i);
  });
});

describe('fetchSvgFromUrl', () => {
  it('fetches and returns SVG markup and suggested name', async () => {
    const mockSvg = '<svg viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg>';
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      url: 'https://example.com/icons/floral-wreath.svg',
      headers: new Headers({ 'content-type': 'image/svg+xml' }),
      text: async () => mockSvg,
    } as unknown as Response);

    const res = await fetchSvgFromUrl('https://example.com/icons/floral-wreath.svg');
    expect(res.svg).toBe(mockSvg);
    expect(res.suggestedName).toBe('floral wreath');
  });

  it('rejects HTML webpage responses cleanly', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      url: 'https://example.com/page',
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      text: async () => '<!doctype html><html><body>Hi</body></html>',
    } as unknown as Response);

    await expect(fetchSvgFromUrl('https://example.com/page')).rejects.toThrow(
      /HTML webpage/i,
    );
  });

  it('surfaces CORS/network TypeError with paste-fallback guidance', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(
      fetchSvgFromUrl('https://blocked.example.com/shape.svg'),
    ).rejects.toMatchObject({
      kind: 'cors',
    });
  });
});

describe('searchIconify', () => {
  it('maps Iconify API response with license metadata', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        icons: ['lucide:heart'],
        collections: {
          lucide: {
            name: 'Lucide',
            license: { title: 'ISC License', spdx: 'ISC' },
          },
        },
      }),
    } as unknown as Response);

    const items = await searchIconify('heart');
    expect(items).toHaveLength(1);
    expect(items[0].provider).toBe('iconify');
    expect(items[0].title).toBe('heart');
    expect(items[0].license).toBe('ISC');
    expect(items[0].svgUrl).toContain('api.iconify.design/lucide/heart.svg');
  });
});

describe('searchWikimediaSvgs', () => {
  it('filters to image/svg+xml and strips HTML from license/artist fields', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        query: {
          pages: {
            '1': {
              pageid: 1,
              title: 'File:Gold_star.svg',
              imageinfo: [
                {
                  url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Gold_star.svg',
                  thumburl: 'https://upload.wikimedia.org/thumb/Gold_star.png',
                  descriptionurl: 'https://commons.wikimedia.org/wiki/File:Gold_star.svg',
                  mime: 'image/svg+xml',
                  extmetadata: {
                    LicenseShortName: { value: 'CC0' },
                    Artist: { value: '<a href="https://example.com">Jane</a>' },
                  },
                },
              ],
            },
            '2': {
              pageid: 2,
              title: 'File:Photo.jpg',
              imageinfo: [{ mime: 'image/jpeg', url: 'https://example.com/p.jpg' }],
            },
          },
        },
      }),
    } as unknown as Response);

    const items = await searchWikimediaSvgs('star');
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Gold star');
    expect(items[0].license).toBe('CC0');
    expect(items[0].attribution).toBe('Jane');
  });
});
