import createClient from "openapi-fetch";

import type { components, paths } from "@contracts/crva";

export type Crva = components["schemas"]["Crva"];

/** A typed client for one city's CRVA API, through this app's proxy route. */
export function crvaClient(cityId: string) {
  const path = `/api/v1/city/${encodeURIComponent(cityId)}/crva`;
  // openapi-fetch needs an absolute URL; requests only run in the browser.
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return createClient<paths>({ baseUrl: `${origin}${path}` });
}

export async function result<T>(request: Promise<{ data?: T; response: Response }>): Promise<T> {
  const { data, response } = await request;
  if (!response.ok || data === undefined) {
    throw new Error(`The CRVA service could not complete this request (${response.status}).`);
  }
  return data;
}
