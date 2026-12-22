import { afterEach, describe, expect, it, vi } from "vitest";
import { CrvaApiError, crvaClient, errorDetail, result } from "@/api/client";

afterEach(() => vi.restoreAllMocks());

describe("CRVA client errors", () => {
  it("reads the reason from FastAPI, validation issues and the proxy", () => {
    expect(errorDetail({ detail: "The answers changed. Generate a new version." })).toBe(
      "The answers changed. Generate a new version.",
    );
    expect(errorDetail({ detail: [{ msg: "Field required" }, { msg: "Unknown level" }] })).toBe(
      "Field required; Unknown level",
    );
    expect(errorDetail({ error: { message: "CRVA service timed out" } })).toBe("CRVA service timed out");
    expect(errorDetail(undefined)).toBeNull();
    expect(errorDetail("Bad gateway")).toBeNull();
  });

  it("keeps the status and the API's reason when a request is refused", async () => {
    const detail = "The CRVA is incomplete. Missing steps: ['e2']. Answers to confirm: [].";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ detail }, { status: 409 }));
    const api = crvaClient("riverton");

    const error = await result(api.POST("/crva/{crva_id}/ready-to-report", { params: { path: { crva_id: "one" } } }))
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(CrvaApiError);
    expect(error).toMatchObject({ status: 409, detail });
    expect((error as Error).message).toContain(detail);
  });

  it("still fails clearly when the error has no body", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 503 }));
    const api = crvaClient("riverton");

    await expect(result(api.GET("/crva/{crva_id}", { params: { path: { crva_id: "one" } } }))).rejects.toMatchObject({
      status: 503,
      detail: null,
      message: "The CRVA service could not complete this request (503).",
    });
  });
});
