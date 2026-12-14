import type { ParsedSefazReceiptDto } from '@sefaz/contracts';
import {
  SefazCaptchaRequiredError,
  SefazInvalidUrlError,
  SefazParseError,
  SefazTimeoutError,
} from './errors';
import { extractQrMetadata, type ExtractedQrMetadata } from './key-extractor';
import {
  extractIframeUrlIfWrapper,
  parseBrazilianDateTime,
  parseBrazilianNumber,
  parseCurrencyToCents,
  parseSvrsAndGenericNfceHtml,
} from './parsers/svrs.parser';
import { handleMockSefazUrl } from './parsers/mock.parser';

export {
  SefazTimeoutError,
  SefazCaptchaRequiredError,
  SefazInvalidUrlError,
  SefazParseError,
  extractQrMetadata,
  parseSvrsAndGenericNfceHtml,
  parseBrazilianNumber,
  parseCurrencyToCents,
  parseBrazilianDateTime,
};
export type { ExtractedQrMetadata };

export interface FetchSefazOptions {
  timeoutMs: number;
  allowMock?: boolean;
  fetchImpl?: typeof fetch;
}

const DEFAULT_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8',
  'Cache-Control': 'no-cache',
};

export async function fetchAndParseSefazQrCode(
  rawQrCodeUrl: string,
  options: FetchSefazOptions,
): Promise<ParsedSefazReceiptDto> {
  const { timeoutMs, allowMock = process.env.ENABLE_SEFAZ_MOCK !== 'false' } = options;
  const fetchFn = options.fetchImpl ?? globalThis.fetch;

  let meta: ExtractedQrMetadata;
  try {
    meta = extractQrMetadata(rawQrCodeUrl);
  } catch (err) {
    throw new SefazInvalidUrlError(err instanceof Error ? err.message : undefined);
  }

  if (meta.isMock) {
    if (!allowMock) {
      throw new SefazInvalidUrlError('URLs sefaz-mock:// estao desabilitadas neste ambiente');
    }
    return handleMockSefazUrl(meta.normalizedUrl, meta.accessKey, timeoutMs);
  }

  const controller = new AbortController();
  const startedAt = Date.now();
  const timer = setTimeout(() => {
    controller.abort(new SefazTimeoutError(timeoutMs));
  }, timeoutMs);
  if (typeof timer.unref === 'function') timer.unref();

  try {
    const firstResponse = await fetchFn(meta.normalizedUrl, {
      method: 'GET',
      headers: DEFAULT_HEADERS,
      redirect: 'follow',
      signal: controller.signal,
    });

    if (!firstResponse.ok) {
      throw new SefazParseError(
        `Portal SEFAZ (${meta.uf}) respondeu HTTP ${firstResponse.status}`,
        firstResponse.status >= 500 || firstResponse.status === 429,
      );
    }

    const cookieHeader = extractSetCookieHeader(firstResponse.headers);
    let html = await decodeResponseHtml(firstResponse);

    // Alguns portais SVRS (ex: RJ/RS) servem um container com iframe apontando para a acao real do DANFE
    const iframeUrl = extractIframeUrlIfWrapper(html, firstResponse.url || meta.normalizedUrl);
    if (iframeUrl && Date.now() - startedAt < timeoutMs) {
      const iframeHeaders: Record<string, string> = {
        ...DEFAULT_HEADERS,
        Referer: firstResponse.url || meta.normalizedUrl,
      };
      if (cookieHeader) {
        iframeHeaders.Cookie = cookieHeader;
      }

      const secondResponse = await fetchFn(iframeUrl, {
        method: 'GET',
        headers: iframeHeaders,
        redirect: 'follow',
        signal: controller.signal,
      });

      if (secondResponse.ok) {
        html = await decodeResponseHtml(secondResponse);
      }
    }

    return parseSvrsAndGenericNfceHtml(html, {
      accessKey: meta.accessKey,
      uf: meta.uf,
    });
  } catch (err) {
    if (err instanceof SefazTimeoutError) {
      throw err;
    }
    if (
      controller.signal.aborted ||
      (err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError'))
    ) {
      throw new SefazTimeoutError(timeoutMs);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function decodeResponseHtml(response: Response): Promise<string> {
  const contentType = response.headers.get('content-type') ?? '';
  const buffer = await response.arrayBuffer();
  const isLatin1 = /iso-8859-1|windows-1252|latin1/i.test(contentType);
  const decoder = new TextDecoder(isLatin1 ? 'iso-8859-1' : 'utf-8');
  return decoder.decode(buffer);
}

function extractSetCookieHeader(headers: Headers): string | null {
  const anyHeaders = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof anyHeaders.getSetCookie === 'function') {
    const cookies = anyHeaders.getSetCookie();
    if (cookies.length > 0) {
      return cookies.map((c) => c.split(';')[0]).join('; ');
    }
  }
  const single = headers.get('set-cookie');
  return single ? single.split(';')[0] : null;
}
