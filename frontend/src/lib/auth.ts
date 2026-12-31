import "server-only";

import { createAuthClient, type AuthClient, type AuthStore } from "@open-earth-foundation/ds-auth";
import { cookies } from "next/headers";

import { seal, unseal } from "./seal";

/**
 * Sign-in through the core identity service with the ds-auth SDK (CC-1473).
 * It is on when IDENTITY_ISSUER is set. Off, the proxy sends CRVA_DEV_TOKEN, which
 * the mock API accepts, and nobody signs in.
 *
 * The SDK runs here on the server: tokens stay in an encrypted httpOnly cookie and
 * the browser never sees them.
 */
export const SESSION_COOKIE = "crva-auth-session";
const RETURN_COOKIE = "crva-auth-return-to";

export function signInEnabled(): boolean {
  return Boolean(process.env.IDENTITY_ISSUER);
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set when IDENTITY_ISSUER is set`);
  return value;
}

/** This app's public origin, as registered with the identity service. */
export function publicOrigin(): string {
  return required("CRVA_PUBLIC_ORIGIN").replace(/\/+$/, "");
}

function sessionSecret(): string {
  const secret = required("CRVA_SESSION_SECRET");
  if (secret.length < 32) throw new Error("CRVA_SESSION_SECRET must be at least 32 characters");
  return secret;
}

let client: AuthClient | undefined;

/** One client per server process: it caches discovery and the signing keys. */
export function auth(): AuthClient {
  client ??= createAuthClient({
    issuer: required("IDENTITY_ISSUER"),
    clientId: process.env.IDENTITY_CLIENT_ID || "crva-web",
    redirectUri: `${publicOrigin()}/auth/callback`,
    postLogoutRedirectUri: `${publicOrigin()}/auth/signed-out`,
    // Looked up on each call, not kept from the first one, so a replaced global fetch is used.
    fetch: (input, init) => fetch(input, init),
  });
  return client;
}

function cookieOptions(maxAge: number) {
  return { httpOnly: true, secure: publicOrigin().startsWith("https:"), sameSite: "lax" as const, path: "/", maxAge };
}

/** The current user's sign-in state, in encrypted cookies. */
export async function authStore(): Promise<AuthStore> {
  const jar = await cookies();
  const secret = sessionSecret();
  return {
    get: async (key) => {
      const value = jar.get(`crva-auth-${key}`)?.value;
      return value ? unseal(value, secret) : undefined;
    },
    set: async (key, value) => {
      // The pending sign-in lives 10 minutes; a session as long as its refresh token (30 days).
      jar.set(`crva-auth-${key}`, await seal(value, secret), cookieOptions(key === "pending" ? 600 : 30 * 24 * 3600));
    },
    delete: (key) => void jar.delete(`crva-auth-${key}`),
  };
}

/** A path on this app, or `/`. Never another origin. */
export function safeReturnTo(value: string | null | undefined): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/";
}

export async function rememberReturnTo(path: string): Promise<void> {
  (await cookies()).set(RETURN_COOKIE, safeReturnTo(path), cookieOptions(600));
}

export async function takeReturnTo(): Promise<string> {
  const jar = await cookies();
  const path = safeReturnTo(jar.get(RETURN_COOKIE)?.value);
  jar.delete(RETURN_COOKIE);
  return path;
}

/** The bearer token sent to the CRVA API: the user's access token, refreshed when needed. */
export async function upstreamToken(): Promise<string> {
  if (!signInEnabled()) return process.env.CRVA_DEV_TOKEN || "dev-token";
  return auth().getAccessToken(await authStore());
}

export interface Account {
  name: string | null;
  email: string | null;
}

/** Who is signed in, from the id_token kept at sign-in. Null when sign-in is off or nobody is. */
export async function currentAccount(): Promise<Account | null> {
  if (!signInEnabled()) return null;
  const user = (await auth().getSession(await authStore()))?.user;
  return user ? { name: user.name ?? null, email: user.email ?? null } : null;
}
