import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GET, POST } from "@/app/api/v1/city/[city]/crva/[...path]/route";
import { logger } from "@/lib/logger";
import { SOURCE_INVENTORY_KEY } from "@domain/source-version";
import { steps, required, type Taxonomy, type Inputs } from "@domain/workflow";
import { testForm } from "./form";
import { userAnswer } from "@domain/answers";
import { contextDemo } from "@/lib/crva/context-demo";
import { climateDemo } from "@/lib/crva/climate-demo";
import { prioritiesDemo } from "@/lib/crva/priorities-demo";
import taxonomy from "../../backend/app/mock/fixtures/riverton/taxonomy.json";

function completedInputs(): Inputs {
  const form = testForm({ taxonomy: taxonomy as Taxonomy });
  for (const step of steps.filter(required)) {
    form.step = step;
    if (step.startsWith("a")) contextDemo(form);
    else if (/^[bc]/.test(step)) climateDemo(form);
    else prioritiesDemo(form);
  }
  const { answers, levels, terms, adaptiveFactors, keyRisks, priorityRiskIds } = form;
  return { answers, levels, terms, adaptiveFactors, keyRisks, priorityRiskIds };
}

vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn() } }));

type Ctx = Parameters<typeof GET>[1];
const ctx = (city: string, path: string[]) => ({ params: Promise.resolve({ city, path }) }) as Ctx;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("CRVA proxy", () => {
  it("forwards to the CRVA API with the token, the city and the scenario", async () => {
    vi.stubEnv("CRVA_API_URL", "http://mock:8082");
    const fetchMock = vi.fn().mockResolvedValue(Response.json([]));
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest(
      "http://app/api/v1/city/city-1/crva/crva/abc/suggestions?step=b12",
      {
        headers: { "x-mock-scenario": "slow", cookie: "secret=1" },
      },
    );
    const res = await GET(req, ctx("city-1", ["crva", "abc", "suggestions"]));

    expect(res.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("http://mock:8082/crva/abc/suggestions?step=b12");
    const headers = init.headers as Headers;
    expect(headers.get("authorization")).toMatch(/^Bearer /);
    expect(headers.get("x-city-id")).toBe("city-1");
    expect(headers.get("x-mock-scenario")).toBe("slow");
    expect(headers.get("cookie")).toBeNull();
  });

  it("passes the body and the status through", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ id: "1" }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest("http://app/api/v1/city/c/crva/crva", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "CRVA 2026" }),
    });
    const res = await POST(req, ctx("c", ["crva"]));

    expect(res.status).toBe(201);
    const body = new TextDecoder().decode(fetchMock.mock.calls[0][1].body);
    expect(JSON.parse(body)).toEqual({ title: "CRVA 2026" });
  });

  it("rejects unsafe path segments before calling upstream", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await GET(new NextRequest("http://app/x"), ctx("c", ["..", "health"]));

    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 502 and logs the cause when the CRVA API is unreachable", async () => {
    const err = new TypeError("fetch failed", {
      cause: new Error("connect ECONNREFUSED"),
    });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(err));

    const res = await GET(new NextRequest("http://app/x?secret=1"), ctx("c", ["crva"]));

    expect(res.status).toBe(502);
    expect(logger.error).toHaveBeenCalledWith(
      { err, method: "GET", path: "/crva", city: "c", timedOut: false },
      "CRVA proxy request failed",
    );
  });

  it("returns 504 and logs it when the CRVA API times out", async () => {
    const err = new DOMException("The operation was aborted due to timeout", "TimeoutError");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(err));

    const res = await GET(new NextRequest("http://app/x"), ctx("c", ["crva"]));

    expect(res.status).toBe(504);
    expect(await res.json()).toEqual({
      error: { message: "CRVA service timed out" },
    });
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ err, timedOut: true }),
      "CRVA proxy request failed",
    );
  });

  it.each(["add", "remove", "edit", "legacy"])("blocks readiness after a source %s without forwarding the write", async (change) => {
    const original = { documentId: "doc", file: "plan.pdf", version: 1, details: { title: "Plan", covers: [] } };
    const current = change === "remove" ? [] : change === "add" ? [original, { ...original, documentId: "other" }] : [{ ...original, details: { ...original.details, title: "Changed title" } }];
    const fetchMock = vi.fn(async (url: URL, init?: RequestInit) => {
      expect(init?.method).not.toBe("POST");
      if (url.pathname.endsWith("/documents")) return Response.json(current);
      if (url.pathname.endsWith("/versions")) return Response.json([{ version: 1 }]);
      return Response.json({ answers: change === "legacy" ? {} : { [SOURCE_INVENTORY_KEY]: { value: { documents: [original] } } } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(new NextRequest("http://app/api", { method: "POST" }), ctx("city", ["crva", "one", "ready-to-report"]));
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("SOURCES_CHANGED");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it.each([true, false])("verifies the frozen answers before handoff (confirmed: %s)", async (confirmed) => {
    const inputs = completedInputs();
    inputs.terms.confirmed = confirmed;
    const document = { documentId: "doc", file: "plan.pdf", version: 2, details: { title: "Updated", covers: [] } };
    const fetchMock = vi.fn(async (url: URL, init?: RequestInit) => {
      if (init?.method === "POST") return Response.json({ version: 2, readyAt: "2026-12-15T12:00:00Z" });
      if (url.pathname.endsWith("/documents")) return Response.json([document]);
      if (url.pathname.endsWith("/versions")) return Response.json([{ version: 2 }, { version: 1 }]);
      if (url.pathname === "/crva/taxonomy") return Response.json(taxonomy);
      expect(url.pathname).toMatch(/versions\/2$/);
      return Response.json({
        ...inputs, crva: { mode: "manual", aiConsent: false },
        answers: { ...inputs.answers, [SOURCE_INVENTORY_KEY]: userAnswer({ documents: [document] }) },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(new NextRequest("http://app/api", { method: "POST" }), ctx("city", ["crva", "one", "ready-to-report"]));
    expect(response.status).toBe(confirmed ? 200 : 409);
    if (!confirmed) expect((await response.json()).error.code).toBe("INCOMPLETE");
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(confirmed ? 1 : 0);
  });

  it("fails closed when current source documents cannot be checked", async () => {
    const fetchMock = vi.fn(async (url: URL, init?: RequestInit) => {
      expect(init?.method).not.toBe("POST");
      return url.pathname.endsWith("/versions") ? Response.json([{ version: 1 }]) : new Response(null, { status: 503 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(new NextRequest("http://app/api", { method: "POST" }), ctx("city", ["crva", "one", "ready-to-report"]));
    expect(response.status).toBe(502);
    expect(fetchMock.mock.calls).toHaveLength(2);
  });
});
