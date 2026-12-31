import { NextResponse } from "next/server";

import { auth, authStore } from "@/lib/auth";
import { logger } from "@/lib/logger";

/**
 * Signs out of every platform app: clears this app's session, revokes the refresh
 * token, then sends the browser to identity to end the identity session.
 */
export async function POST() {
  const { url, revoked } = await auth().signOut(await authStore());
  if (!revoked) logger.warn("Refresh token not revoked at sign-out; it expires on its own");
  return NextResponse.redirect(url, 303);
}
