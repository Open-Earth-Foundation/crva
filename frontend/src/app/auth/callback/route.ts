import { AuthError } from "@open-earth-foundation/ds-auth";
import { NextResponse, type NextRequest } from "next/server";

import { auth, authStore, publicOrigin, takeReturnTo } from "@/lib/auth";
import { logger } from "@/lib/logger";

/** The redirect URI: checks the identity answer, exchanges the code and starts the session. */
export async function GET(request: NextRequest) {
  try {
    await auth().handleCallback(await authStore(), request.url);
  } catch (error) {
    if (error instanceof AuthError && error.needsInteraction) {
      // The silent sign-in found no identity session: show the sign-in page.
      return NextResponse.redirect(`${publicOrigin()}/auth/login?prompt=login`);
    }
    logger.warn({ code: error instanceof AuthError ? error.code : "unexpected", err: error }, "Sign-in failed");
    return NextResponse.redirect(`${publicOrigin()}/auth/signed-out?error=sign-in-failed`);
  }
  return NextResponse.redirect(`${publicOrigin()}${await takeReturnTo()}`);
}
