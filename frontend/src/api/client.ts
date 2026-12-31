import createClient from "openapi-fetch";

import type { components, paths } from "@contracts/crva";

import { goToSignIn, SIGN_IN_HEADER } from "./sign-in";

export type Crva = components["schemas"]["Crva"];

/** A typed client for one city's CRVA API, through this app's proxy route. */
export function crvaClient(cityId: string) {
  const path = `/api/v1/city/${encodeURIComponent(cityId)}/crva`;
  // openapi-fetch needs an absolute URL; requests only run in the browser.
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const client = createClient<paths>({ baseUrl: `${origin}${path}` });
  client.use({
    onResponse({ response }) {
      // Only the proxy's own 401: one from the CRVA API would loop through sign-in.
      if (response.status === 401 && response.headers.get(SIGN_IN_HEADER)) goToSignIn();
    },
  });
  return client;
}

/** A failed CRVA request. `detail` is the API's own reason, e.g. why a CRVA cannot be marked ready. */
export class CrvaApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string | null,
  ) {
    super(
      detail
        ? `The CRVA service refused this request (${status}): ${detail}`
        : `The CRVA service could not complete this request (${status}).`,
    );
    this.name = "CrvaApiError";
  }
}

/** The reason in an error body: FastAPI's `detail` (text or validation issues) or the proxy's `error.message`. */
export function errorDetail(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const { detail, error } = body as { detail?: unknown; error?: { message?: unknown } };
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail.map((issue) => (issue as { msg?: unknown })?.msg).filter((msg) => typeof msg === "string");
    return messages.length ? messages.join("; ") : null;
  }
  return typeof error?.message === "string" ? error.message : null;
}

export async function result<T>(request: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const { data, error, response } = await request;
  if (!response.ok || data === undefined) throw new CrvaApiError(response.status, errorDetail(error));
  return data;
}
