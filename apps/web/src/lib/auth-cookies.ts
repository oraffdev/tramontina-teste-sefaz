import { jwtVerify } from 'jose';

export const ACCESS_TOKEN_COOKIE = 'sefaz_access_token';
export const REFRESH_TOKEN_COOKIE = 'sefaz_refresh_token';

export function getBackendInternalUrl(): string {
  return process.env.BACKEND_INTERNAL_URL || 'http://localhost:3101';
}

export async function verifyAccessTokenFast(token: string | undefined): Promise<{
  valid: boolean;
  needsProactiveRefresh: boolean;
}> {
  if (!token) {
    return { valid: false, needsProactiveRefresh: true };
  }

  try {
    const secret = new TextEncoder().encode(
      process.env.JWT_ACCESS_SECRET || 'dev-sefaz-nutri-fin-jwt-access-secret-2026-secure-key',
    );
    const { payload } = await jwtVerify(token, secret);
    const expMs = (payload.exp ?? 0) * 1000;
    const remainingMs = expMs - Date.now();

    return {
      valid: remainingMs > 5_000,
      needsProactiveRefresh: remainingMs < 60_000,
    };
  } catch {
    return { valid: false, needsProactiveRefresh: true };
  }
}

export function parseSetCookieValues(setCookieHeaders: string[]): Array<{
  name: string;
  value: string;
  raw: string;
}> {
  const parsed: Array<{ name: string; value: string; raw: string }> = [];
  for (const header of setCookieHeaders) {
    const firstPair = header.split(';')[0] ?? '';
    const eqIndex = firstPair.indexOf('=');
    if (eqIndex > 0) {
      parsed.push({
        name: firstPair.slice(0, eqIndex).trim(),
        value: decodeURIComponent(firstPair.slice(eqIndex + 1).trim()),
        raw: header,
      });
    }
  }
  return parsed;
}
