/**
 * src/features/svg-import/sources.ts
 *
 * Client-side fetchers for direct public SVG URLs and free, openly licensed
 * CORS-enabled vector libraries (Iconify and Wikimedia Commons).
 */

import { MAX_SVG_BYTES } from './parseSvg';

export type LibraryProvider = 'iconify' | 'wikimedia';

export interface LibrarySvgItem {
  id: string;
  title: string;
  provider: LibraryProvider;
  /** Safe thumbnail URL displayed inside an isolated <img> tag. */
  previewUrl: string;
  /** Direct CORS-enabled SVG URL used when importing. */
  svgUrl: string;
  /** Human-readable license label (e.g. "MIT", "CC0", "Public domain"). */
  license: string;
  /** Collection or author attribution shown in the UI. */
  attribution: string;
  /** Optional source webpage URL for attribution. */
  sourcePageUrl?: string;
}

export class SvgFetchError extends Error {
  readonly kind: 'invalid-url' | 'cors' | 'not-svg' | 'too-large' | 'http' | 'aborted';

  constructor(
    kind: SvgFetchError['kind'],
    message: string,
  ) {
    super(message);
    this.name = 'SvgFetchError';
    this.kind = kind;
  }
}

const DEFAULT_TIMEOUT_MS = 12_000;

/**
 * Validates that a user-entered string is a safe public HTTPS URL.
 */
export const validatePublicSvgUrl = (rawUrl: string): URL => {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new SvgFetchError('invalid-url', 'Enter a public HTTPS URL to an .svg file.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new SvgFetchError(
      'invalid-url',
      'That does not look like a valid URL. Include https:// at the start.',
    );
  }

  if (parsed.protocol !== 'https:') {
    throw new SvgFetchError(
      'invalid-url',
      'Only public https:// URLs are supported for direct import.',
    );
  }

  return parsed;
};

const createTimeoutSignal = (
  outerSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void } => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onOuterAbort = (): void => controller.abort();
  if (outerSignal) {
    if (outerSignal.aborted) {
      controller.abort();
    } else {
      outerSignal.addEventListener('abort', onOuterAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      outerSignal?.removeEventListener('abort', onOuterAbort);
    },
  };
};

/**
 * Fetches raw SVG markup from a public CORS-enabled HTTPS URL.
 */
export const fetchSvgFromUrl = async (
  rawUrl: string,
  options: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<{ svg: string; finalUrl: string; suggestedName: string }> => {
  const parsed = validatePublicSvgUrl(rawUrl);
  const { signal, cleanup } = createTimeoutSignal(
    options.signal,
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );

  try {
    let response: Response;
    try {
      response = await fetch(parsed.toString(), {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        signal,
        headers: {
          Accept: 'image/svg+xml, application/xml, text/xml, text/plain;q=0.8',
        },
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new SvgFetchError(
          'aborted',
          options.signal?.aborted
            ? 'Import cancelled.'
            : 'Request timed out while fetching the SVG URL.',
        );
      }
      throw new SvgFetchError(
        'cors',
        'Could not fetch this URL directly from the browser (the site may block cross-origin requests / CORS). Download the .svg file and use the Paste / Upload SVG tab instead.',
      );
    }

    if (!response.ok) {
      throw new SvgFetchError(
        'http',
        `Server returned HTTP ${response.status} (${response.statusText || 'Error'}).`,
      );
    }

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
      const length = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(length) && length > MAX_SVG_BYTES) {
        throw new SvgFetchError(
          'too-large',
          'This SVG file exceeds the 2 MB size limit.',
        );
      }
    }

    const text = await response.text();
    if (text.length > MAX_SVG_BYTES) {
      throw new SvgFetchError(
        'too-large',
        'This SVG file exceeds the 2 MB size limit.',
      );
    }

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    const looksLikeHtml =
      contentType.includes('text/html') ||
      /^\s*(?:<!doctype html|<html[\s>])/i.test(text);

    if (looksLikeHtml) {
      throw new SvgFetchError(
        'not-svg',
        'This URL returned an HTML webpage instead of an SVG file. Paste a direct link ending in .svg.',
      );
    }

    if (!/<svg[\s>]/i.test(text)) {
      throw new SvgFetchError(
        'not-svg',
        'The response did not contain valid <svg> markup.',
      );
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    const lastSegment = segments[segments.length - 1] ?? 'Imported SVG';
    const suggestedName = decodeURIComponent(lastSegment)
      .replace(/\.svg$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim() || 'Imported SVG';

    return {
      svg: text,
      finalUrl: response.url || parsed.toString(),
      suggestedName,
    };
  } finally {
    cleanup();
  }
};

interface IconifySearchResponse {
  icons?: string[];
  collections?: Record<
    string,
    {
      name?: string;
      author?: { name?: string };
      license?: { title?: string; spdx?: string };
    }
  >;
}

/**
 * Searches openly licensed icons via the CORS-enabled Iconify public API.
 */
export const searchIconify = async (
  query: string,
  options: { limit?: number; signal?: AbortSignal } = {},
): Promise<LibrarySvgItem[]> => {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const limit = Math.max(1, Math.min(48, options.limit ?? 24));
  const url = `https://api.iconify.design/search?query=${encodeURIComponent(trimmed)}&limit=${limit}`;
  const { signal, cleanup } = createTimeoutSignal(
    options.signal,
    DEFAULT_TIMEOUT_MS,
  );

  try {
    const response = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      signal,
    });
    if (!response.ok) {
      throw new SvgFetchError(
        'http',
        `Iconify search failed (HTTP ${response.status}).`,
      );
    }

    const data = (await response.json()) as IconifySearchResponse;
    const icons = Array.isArray(data.icons) ? data.icons : [];
    const collections = data.collections ?? {};

    return icons
      .filter((iconId) => typeof iconId === 'string' && iconId.includes(':'))
      .map((iconId) => {
        const [prefix, iconName] = iconId.split(':', 2);
        const collection = collections[prefix];
        const license =
          collection?.license?.spdx ??
          collection?.license?.title ??
          'Open license';
        const collectionName = collection?.name ?? prefix;
        const encodedPrefix = encodeURIComponent(prefix);
        const encodedName = encodeURIComponent(iconName);

        return {
          id: `iconify:${iconId}`,
          title: iconName.replace(/[-_]+/g, ' '),
          provider: 'iconify' as const,
          previewUrl: `https://api.iconify.design/${encodedPrefix}/${encodedName}.svg?color=%2310b981&height=64`,
          svgUrl: `https://api.iconify.design/${encodedPrefix}/${encodedName}.svg?height=96`,
          license,
          attribution: collectionName,
          sourcePageUrl: `https://icon-sets.iconify.design/${encodedPrefix}/${encodedName}/`,
        };
      });
  } catch (err) {
    if (err instanceof SvgFetchError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new SvgFetchError('aborted', 'Search cancelled.');
    }
    throw new SvgFetchError(
      'cors',
      'Could not reach the Iconify public API. Check your internet connection and try again.',
    );
  } finally {
    cleanup();
  }
};

interface WikimediaPage {
  pageid?: number;
  title?: string;
  imageinfo?: Array<{
    url?: string;
    thumburl?: string;
    descriptionurl?: string;
    mime?: string;
    extmetadata?: {
      LicenseShortName?: { value?: string };
      Artist?: { value?: string };
    };
  }>;
}

interface WikimediaResponse {
  query?: {
    pages?: Record<string, WikimediaPage>;
  };
}

const stripHtmlTags = (value: string | undefined): string => {
  if (!value) return '';
  return value.replace(/<[^>]*>/g, '').trim();
};

/**
 * Searches public-domain and Creative Commons SVGs on Wikimedia Commons.
 * Uses `origin=*` so the MediaWiki API responds with CORS headers.
 */
export const searchWikimediaSvgs = async (
  query: string,
  options: { limit?: number; signal?: AbortSignal } = {},
): Promise<LibrarySvgItem[]> => {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const limit = Math.max(1, Math.min(30, options.limit ?? 18));
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: `filetype:svg ${trimmed}`,
    gsrlimit: String(limit),
    prop: 'imageinfo',
    iiprop: 'url|mime|extmetadata',
    iiurlwidth: '128',
    format: 'json',
    origin: '*',
  });

  const url = `https://commons.wikimedia.org/w/api.php?${params.toString()}`;
  const { signal, cleanup } = createTimeoutSignal(
    options.signal,
    DEFAULT_TIMEOUT_MS,
  );

  try {
    const response = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      signal,
    });
    if (!response.ok) {
      throw new SvgFetchError(
        'http',
        `Wikimedia Commons search failed (HTTP ${response.status}).`,
      );
    }

    const data = (await response.json()) as WikimediaResponse;
    const pages = Object.values(data.query?.pages ?? {});
    const results: LibrarySvgItem[] = [];

    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info || info.mime !== 'image/svg+xml' || !info.url) continue;

      const rawTitle = page.title ?? 'Wikimedia SVG';
      const cleanTitle = rawTitle
        .replace(/^File:/i, '')
        .replace(/\.svg$/i, '')
        .replace(/_/g, ' ')
        .trim();

      const license =
        stripHtmlTags(info.extmetadata?.LicenseShortName?.value) ||
        'Check license';
      const artist =
        stripHtmlTags(info.extmetadata?.Artist?.value) || 'Wikimedia Commons';

      results.push({
        id: `wikimedia:${page.pageid ?? cleanTitle}`,
        title: cleanTitle,
        provider: 'wikimedia',
        previewUrl: info.thumburl || info.url,
        svgUrl: info.url,
        license,
        attribution: artist.slice(0, 80),
        sourcePageUrl: info.descriptionurl,
      });
    }

    return results;
  } catch (err) {
    if (err instanceof SvgFetchError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new SvgFetchError('aborted', 'Search cancelled.');
    }
    throw new SvgFetchError(
      'cors',
      'Could not reach Wikimedia Commons. Check your internet connection and try again.',
    );
  } finally {
    cleanup();
  }
};
