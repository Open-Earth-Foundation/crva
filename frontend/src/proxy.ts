import { NextResponse, type NextRequest } from "next/server";

/**
 * Pages need a signed-in user when sign-in is on (IDENTITY_ISSUER set). This only
 * checks that a session cookie is there; the proxy route checks the session itself
 * and the browser comes back here to sign in when it has ended.
 */
export function proxy(request: NextRequest) {
  if (!process.env.IDENTITY_ISSUER || request.cookies.has("crva-auth-session")) return NextResponse.next();
  const origin = process.env.CRVA_PUBLIC_ORIGIN?.replace(/\/+$/, "") || request.nextUrl.origin;
  const login = new URL("/auth/login", origin);
  login.searchParams.set("returnTo", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(login);
}

export const config = {
  // Pages only: API routes answer 401 themselves, and /auth/* is the sign-in flow.
  matcher: ["/((?!api/|auth/|_next/|favicon\\.ico|icon\\.svg).*)"],
};
