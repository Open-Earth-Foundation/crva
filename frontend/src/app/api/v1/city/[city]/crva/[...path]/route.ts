import { NextRequest, NextResponse } from "next/server";

import { upstreamToken } from "@/lib/auth";
import { crvaApiUrl } from "@/lib/config";
import { logger } from "@/lib/logger";
import { sourceVersionStatus } from "@domain/source-version";
import { versionValues } from "@domain/version-data";
import { progressFor } from "@domain/progress";
import { assessmentMode, assessmentState, type SourceDocument, type Taxonomy, type Version, type VersionBundle } from "@domain/workflow";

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
    if (req.method === "POST" && path.length === 3 && path[0] === "crva" && path[2] === "ready-to-report") {
      const read = async <T>(suffix: string): Promise<T> => {
        const response = await fetch(new URL(suffix, target), {
          headers,
          cache: "no-store",
          redirect: "manual",
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) throw new Error("Could not verify source documents");
        return response.json();
      };
      const [versions, documents] = await Promise.all([
        read<Version[]>("versions"),
        read<SourceDocument[]>("documents"),
      ]);
      const conflict = (message: string, code?: string) => NextResponse.json({ error: { code, message } }, { status: 409 });
      if (!versions[0]) return conflict("Generate a report version before marking it ready.");
      const bundle = await read<VersionBundle>(`versions/${versions[0].version}`);
      if (sourceVersionStatus(bundle, documents) !== "current") {
        return conflict(
          "Source documents changed or could not be verified. Generate a new version before marking it ready to report.",
          "SOURCES_CHANGED",
        );
      }
      const taxonomy = await read<Taxonomy>("../taxonomy");
      const assisted = assessmentMode(bundle.crva) === "clima";
      const frozen = assessmentState(versionValues(bundle, bundle.crva), taxonomy, assisted);
      if (!progressFor(frozen).ready) return conflict("Complete and confirm core answers before reporting.", "INCOMPLETE");
    }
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
