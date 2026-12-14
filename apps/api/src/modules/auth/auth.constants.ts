import type { Request } from 'express';

export const ACCESS_TOKEN_COOKIE = 'sefaz_access_token';
export const REFRESH_TOKEN_COOKIE = 'sefaz_refresh_token';

export interface JwtAccessPayload {
  sub: string;
  email: string;
  name: string;
  type: 'access';
  iat?: number;
  exp?: number;
}

export interface JwtRefreshPayload {
  sub: string;
  jti: string;
  type: 'refresh';
  iat?: number;
  exp?: number;
}

export function extractCookieFromRequest(req: Request | undefined, cookieName: string): string | null {
  if (!req) return null;

  if (req.cookies && typeof req.cookies[cookieName] === 'string' && req.cookies[cookieName]) {
    return req.cookies[cookieName];
  }

  const rawHeader = req.headers?.cookie;
  if (!rawHeader) return null;

  for (const part of rawHeader.split(';')) {
    const [k, ...vParts] = part.trim().split('=');
    if (k === cookieName && vParts.length > 0) {
      return decodeURIComponent(vParts.join('='));
    }
  }

  return null;
}
