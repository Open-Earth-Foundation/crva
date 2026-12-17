import { NextRequest, NextResponse } from "next/server";

import { upstreamToken } from "@/lib/auth";
import { crvaApiUrl } from "@/lib/config";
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

  const hasBody = !["GET", "HEAD"].includes(req.method);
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
      if (!versions[0])
        return NextResponse.json(
          { error: { message: "Generate a report version before marking it ready." } },
          { status: 409 },
        );
      const bundle = await read<VersionBundle>(`versions/${versions[0].version}`);
      if (sourceVersionStatus(bundle, documents) !== "current") {
        return NextResponse.json(
          {
            error: {
              code: "SOURCES_CHANGED",
              message:
                "Source documents changed or could not be verified. Generate a new version before marking it ready to report.",
            },
          },
          { status: 409 },
        );
      }
      const taxonomy = await read<Taxonomy>("../taxonomy");
      const assisted = assessmentMode(bundle.crva) === "clima";
      if (!progressFor(assessmentState(versionValues(bundle, bundle.crva), taxonomy, assisted)).ready) {
        return NextResponse.json(
          { error: { code: "INCOMPLETE", message: "Complete and confirm core answers before reporting." } },
          { status: 409 },
        );
      }
    }
    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body: hasBody ? await req.arrayBuffer() : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "manual",
      cache: "no-store",
    });
    return new Response(upstream.status === 204 ? null : upstream.body, {
      status: upstream.status,
      headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
    });
  } catch {
    return NextResponse.json({ error: { message: "CRVA service unavailable" } }, { status: 502 });
  }
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
