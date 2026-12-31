import { NextResponse, type NextRequest } from "next/server";

import { auth, authStore, rememberReturnTo } from "@/lib/auth";

/**
 * Starts a sign-in. By default a silent one (`prompt=none`): a user already signed
 * in to another platform app comes straight back. `?prompt=login` shows the
 * identity sign-in page; the callback goes there when the silent one finds no session.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const returnTo = params.get("returnTo");
  if (returnTo) await rememberReturnTo(returnTo);
  const store = await authStore();
  const url = params.get("prompt") === "login" ? await auth().signIn(store) : await auth().signInSilently(store);
  return NextResponse.redirect(url);
}
