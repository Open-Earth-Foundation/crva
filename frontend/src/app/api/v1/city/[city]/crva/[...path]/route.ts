import { NextRequest, NextResponse } from "next/server";

import { upstreamToken } from "@/lib/auth";
import { crvaApiUrl } from "@/lib/config";
import { logger } from "@/lib/logger";

/**
 * Forwards /api/v1/city/{city}/crva/{path} to the CRVA API, the same shape as the
 * CityCatalyst proxy in CC-1381. The browser never calls the API directly: the base
 * URL and the token stay on the server, and the mock needs no CORS.
 */
const TIMEOUT_MS = 60_000;
const PASSED_HEADERS = ["content-type", "x-mock-scenario"];

function isSafeSegment(segment: string): boolean {
  return segment !== "." && segment !== ".." && !/[/\\:]/.test(segment);
}

async function forward(
  req: NextRequest,
  ctx: RouteContext<"/api/v1/city/[city]/crva/[...path]">,
): Promise<Response> {
  const { city, path } = await ctx.params;
  if (!isSafeSegment(city) || !path.every(isSafeSegment)) {
    return NextResponse.json({ error: { message: "Invalid path" } }, { status: 400 });
  }

  const target = new URL(`${path.map(encodeURIComponent).join("/")}`, `${crvaApiUrl()}/`);
  target.search = req.nextUrl.search;

  const headers = new Headers({
    Authorization: `Bearer ${await upstreamToken()}`,
    "X-City-Id": city,
  });
  for (const name of PASSED_HEADERS) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }

  // Read outside the try: a failed client body is not an upstream failure.
  const hasBody = !["GET", "HEAD"].includes(req.method);
  const body = hasBody ? await req.arrayBuffer() : undefined;
  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "manual",
      cache: "no-store",
    });
    return new Response(upstream.status === 204 ? null : upstream.body, {
      status: upstream.status,
      headers: {
        "content-type": upstream.headers.get("content-type") ?? "application/json",
      },
    });
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === "TimeoutError";
    // Path only: the query string could carry data, and the headers carry the token.
    logger.error(
      { err, method: req.method, path: target.pathname, city, timedOut },
      "CRVA proxy request failed",
    );
    return timedOut
      ? NextResponse.json({ error: { message: "CRVA service timed out" } }, { status: 504 })
      : NextResponse.json({ error: { message: "CRVA service unavailable" } }, { status: 502 });
  }
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
