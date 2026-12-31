import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/v1/city/[city]/crva/[...path]/route";
import { SIGN_IN_HEADER } from "@/api/sign-in";
import { authStore, safeReturnTo, upstreamToken } from "@/lib/auth";
import { seal, unseal } from "@/lib/seal";
import { proxy } from "@/proxy";

vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));

// The cookie jar of the current request.
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));

const SECRET = "a-test-secret-that-is-long-enough-32";

function signInOn() {
  // One issuer for every test: lib/auth keeps one client per process.
  vi.stubEnv("IDENTITY_ISSUER", "http://localhost:4000");
  vi.stubEnv("CRVA_PUBLIC_ORIGIN", "http://crva.test");
  vi.stubEnv("CRVA_SESSION_SECRET", SECRET);
}

afterEach(() => {
  jar.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sealed cookies", () => {
  it("round-trips and never stores the plain value", async () => {
    const sealed = await seal('{"tokens":"secret"}', SECRET);
    expect(sealed).not.toContain("secret");
    expect(await unseal(sealed, SECRET)).toBe('{"tokens":"secret"}');
  });

  it("rejects a changed value, another secret and garbage", async () => {
    const sealed = await seal("value", SECRET);
    const [iv, data] = sealed.split(".");
    const flipped = `${iv}.${data!.startsWith("A") ? "B" : "A"}${data!.slice(1)}`;
    expect(await unseal(flipped, SECRET)).toBeUndefined();
    expect(await unseal(sealed, "another-secret-that-is-long-enough")).toBeUndefined();
    expect(await unseal("not-sealed", SECRET)).toBeUndefined();
  });

  it("keeps the store's values sealed in the cookie jar", async () => {
    signInOn();
    const store = await authStore();
    await store.set("session", "tokens");
    expect(jar.get("crva-auth-session")).not.toBe("tokens");
    expect(await store.get("session")).toBe("tokens");
    await store.delete("session");
    expect(await store.get("session")).toBeUndefined();
  });

  it("refuses a short session secret", async () => {
    signInOn();
    vi.stubEnv("CRVA_SESSION_SECRET", "short");
    await expect(authStore()).rejects.toThrow(/at least 32/);
  });
});

describe("return path after sign-in", () => {
  it.each([
    ["/cities/riverton/crva?step=b12", "/cities/riverton/crva?step=b12"],
    ["https://evil.test/", "/"],
    ["//evil.test/", "/"],
    ["/\\evil.test", "/"],
    [null, "/"],
  ])("%s → %s", (input, expected) => {
    expect(safeReturnTo(input)).toBe(expected);
  });
});

describe("page gate", () => {
  it("lets every page through while sign-in is off", () => {
    const res = proxy(new NextRequest("http://crva.test/cities/riverton/crva"));
    expect(res.headers.get("location")).toBeNull();
  });

  it("sends a visitor without a session to sign in, then back", () => {
    signInOn();
    const res = proxy(new NextRequest("http://0.0.0.0:3000/cities/riverton/crva?step=a1"));
    const location = new URL(res.headers.get("location")!);
    expect(location.origin).toBe("http://crva.test");
    expect(location.pathname).toBe("/auth/login");
    expect(location.searchParams.get("returnTo")).toBe("/cities/riverton/crva?step=a1");
  });

  it("lets a visitor with a session cookie through", () => {
    signInOn();
    const req = new NextRequest("http://crva.test/", { headers: { cookie: "crva-auth-session=x" } });
    expect(proxy(req).headers.get("location")).toBeNull();
  });
});

describe("token sent to the CRVA API", () => {
  it("is the dev token while sign-in is off", async () => {
    vi.stubEnv("CRVA_DEV_TOKEN", "dev-123");
    expect(await upstreamToken()).toBe("dev-123");
  });

  it("is the session's access token while it is fresh", async () => {
    signInOn();
    const store = await authStore();
    const tokens = { accessToken: "user-at", refreshToken: "rt", scope: "openid read write", expiresAt: Date.now() + 600_000 };
    await store.set("session", JSON.stringify({ tokens, user: { sub: "u1" } }));
    const fetchMock = vi.fn().mockResolvedValue(Response.json([]));
    vi.stubGlobal("fetch", fetchMock);

    const res = await GET(new NextRequest("http://crva.test/x"), {
      params: Promise.resolve({ city: "c", path: ["crva"] }),
    } as Parameters<typeof GET>[1]);

    expect(res.status).toBe(200);
    expect((fetchMock.mock.calls[0]![1].headers as Headers).get("authorization")).toBe("Bearer user-at");
  });

  it("ends with 401 when identity refuses the refresh, e.g. after sign-out in another app", async () => {
    signInOn();
    const store = await authStore();
    const tokens = { accessToken: "old-at", refreshToken: "revoked-rt", scope: "openid read write", expiresAt: Date.now() - 1 };
    await store.set("session", JSON.stringify({ tokens, user: { sub: "u1" } }));
    const issuer = "http://localhost:4000";
    const discovery = {
      issuer,
      authorization_endpoint: `${issuer}/oauth/authorize/`,
      token_endpoint: `${issuer}/oauth/token/`,
      userinfo_endpoint: `${issuer}/oauth/userinfo/`,
      revocation_endpoint: `${issuer}/oauth/revoke/`,
      introspection_endpoint: `${issuer}/oauth/introspect/`,
      end_session_endpoint: `${issuer}/oauth/end-session/`,
      jwks_uri: `${issuer}/.well-known/jwks.json/`,
      scopes_supported: ["openid", "read", "write"],
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      id_token_signing_alg_values_supported: ["RS256"],
    };
    const fetchMock = vi.fn(async (url: string | URL) =>
      String(url).includes("openid-configuration")
        ? Response.json(discovery)
        : Response.json({ error: "invalid_grant" }, { status: 400 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await GET(new NextRequest("http://crva.test/x"), {
      params: Promise.resolve({ city: "c", path: ["crva"] }),
    } as Parameters<typeof GET>[1]);

    expect(res.status).toBe(401);
    expect(res.headers.get(SIGN_IN_HEADER)).toBe("required");
    expect(jar.has("crva-auth-session")).toBe(false);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).not.toContain("http://mock:8082/crva");
  });

  it("is missing without a session: the proxy answers 401 for the browser to sign in", async () => {
    signInOn();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await GET(new NextRequest("http://crva.test/x"), {
      params: Promise.resolve({ city: "c", path: ["crva"] }),
    } as Parameters<typeof GET>[1]);

    expect(res.status).toBe(401);
    expect(res.headers.get(SIGN_IN_HEADER)).toBe("required");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
