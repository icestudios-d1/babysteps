import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';

const PUBLIC_PATHS = ['/login', '/setup', '/api/auth', '/api/health'];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // ── Inject current path for the root layout's setup-check bypass ────────
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-pathname', pathname);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  // ── Public paths — allow through immediately, no auth check ─────────────
  if (
    PUBLIC_PATHS.some(p => pathname.startsWith(p)) ||
    pathname.startsWith('/_next') ||
    /\.(ico|png|jpg|svg|js|webmanifest|json)$/.test(pathname)
  ) {
    return response;
  }

  // ── Protected paths — validate session ───────────────────────────────────
  // Wrap in try/catch: an invalid or expired JWT token causes NextAuth v5's
  // auth() to throw "Unauthorized" rather than returning null. We treat any
  // auth error the same as "no session" and redirect to login.
  try {
    const session = await auth();
    if (!session?.user) {
      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('callbackUrl', pathname);
      return NextResponse.redirect(loginUrl);
    }
  } catch {
    // Expired/malformed token — clear it and send to login
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('callbackUrl', pathname);
    const redirect = NextResponse.redirect(loginUrl);
    redirect.cookies.delete('authjs.session-token');
    redirect.cookies.delete('__Secure-authjs.session-token');
    return redirect;
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
