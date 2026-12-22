import "server-only";

/**
 * The bearer token sent to the CRVA API.
 *
 * Stub: the mock accepts any token. This is the one place that changes when sign-in
 * through the core identity service / App SDK (CC-1186) is live in dev.
 */
export async function upstreamToken(): Promise<string> {
  return process.env.CRVA_DEV_TOKEN || "dev-token";
}
