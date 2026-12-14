import { NextResponse, type NextRequest } from 'next/server';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  getBackendInternalUrl,
  parseSetCookieValues,
  verifyAccessTokenFast,
} from './lib/auth-cookies';

const AUTH_PAGES = ['/login', '/register'];
const PROTECTED_PREFIXES = ['/dashboard', '/receipts', '/analytics', '/profile'];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isAuthPage = AUTH_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const isProtectedPage =
    pathname === '/' ||
    PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!isAuthPage && !isProtectedPage) {
    return NextResponse.next();
  }

  const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;

  const tokenCheck = await verifyAccessTokenFast(accessToken);
  let isAuthenticated = tokenCheck.valid;
  let refreshedSetCookies: string[] = [];

  // Auto-refresh transparente ANTES do SSR quando o usuario recarrega ou volta horas depois!
  if ((!tokenCheck.valid || tokenCheck.needsProactiveRefresh) && refreshToken) {
    try {
      const refreshRes = await fetch(`${getBackendInternalUrl()}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          cookie: `${REFRESH_TOKEN_COOKIE}=${encodeURIComponent(refreshToken)}`,
          'user-agent': request.headers.get('user-agent') ?? 'nextjs-middleware',
        },
        cache: 'no-store',
      });

      if (refreshRes.ok) {
        const anyHeaders = refreshRes.headers as Headers & { getSetCookie?: () => string[] };
        refreshedSetCookies =
          typeof anyHeaders.getSetCookie === 'function'
            ? anyHeaders.getSetCookie()
            : [refreshRes.headers.get('set-cookie') ?? ''].filter(Boolean);

        const extracted = parseSetCookieValues(refreshedSetCookies);
        for (const c of extracted) {
          request.cookies.set(c.name, c.value);
        }
        isAuthenticated = true;
      } else if (!tokenCheck.valid) {
        isAuthenticated = false;
      }
    } catch {
      // Em falha de rede temporaria mantem validacao local do accessToken se ainda valido
    }
  }

  if (pathname === '/') {
    const target = buildExternalUrl(request, isAuthenticated ? '/dashboard' : '/login');
    const redirectRes = NextResponse.redirect(target);
    appendSetCookies(redirectRes, refreshedSetCookies);
    return redirectRes;
  }

  if (isProtectedPage && !isAuthenticated) {
    const loginUrl = buildExternalUrl(request, '/login');
    const redirectRes = NextResponse.redirect(loginUrl);
    redirectRes.cookies.delete(ACCESS_TOKEN_COOKIE);
    redirectRes.cookies.delete(REFRESH_TOKEN_COOKIE);
    return redirectRes;
  }

  if (isAuthPage && isAuthenticated) {
    const dashUrl = buildExternalUrl(request, '/dashboard');
    const redirectRes = NextResponse.redirect(dashUrl);
    appendSetCookies(redirectRes, refreshedSetCookies);
    return redirectRes;
  }

  // Encaminha os cookies ja atualizados para os Server Components na MESMA requisicao HTTP (Zero Flash!)
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('cookie', request.cookies.toString());

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  appendSetCookies(response, refreshedSetCookies);
  return response;
}

function buildExternalUrl(request: NextRequest, pathname: string): URL {
  const host =
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    request.nextUrl.host;
  const proto =
    request.headers.get('x-forwarded-proto') ||
    (host.endsWith('.trycloudflare.com') || host.endsWith('.vercel.app') ? 'https' : 'http');
  return new URL(pathname, `${proto}://${host}`);
}

function appendSetCookies(response: NextResponse, setCookieHeaders: string[]): void {
  for (const header of setCookieHeaders) {
    response.headers.append('set-cookie', header);
  }
}

export const config = {
  matcher: ['/', '/login', '/register', '/dashboard/:path*', '/receipts/:path*', '/analytics/:path*', '/profile/:path*'],
};
