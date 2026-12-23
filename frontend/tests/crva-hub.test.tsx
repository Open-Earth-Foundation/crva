import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CrvaHub } from "@/components/crva-hub";
import { i18n } from "@/i18n";

function renderHub() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <I18nextProvider i18n={i18n}><QueryClientProvider client={queryClient}>{children}</QueryClientProvider></I18nextProvider>
  );
  return render(<CrvaHub cityId="city-1" />, { wrapper });
}

type Reply = () => Response;
const noProfile: Reply = () => Response.json({ detail: "Not found" }, { status: 404 });

/** Answer each request by method and path, so the hub's parallel queries can arrive in any order. */
function mockApi(routes: Record<string, Reply>) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const request = input as Request;
    const path = new URL(request.url).pathname.replace("/api/v1/city/city-1/crva", "");
    const reply = routes[`${request.method} ${path}`] ?? (path === "/crva/city" ? noProfile : undefined);
    if (!reply) throw new Error(`Unexpected ${request.method} ${path}`);
    return reply();
  });
}
const calls = (fetch: ReturnType<typeof mockApi>, method: string, path: string) =>
  fetch.mock.calls.map(([request]) => request as Request)
    .filter((request) => request.method === method && new URL(request.url).pathname === `/api/v1/city/city-1/crva${path}`);
const draft = {
  id: "1", cityId: "city-1", title: "CRVA 2026", status: "draft", mode: "clima", aiConsent: true,
  partProgress: { A: 0, B: 0, C: 0, D: 0, E: 0 }, changedSinceVersion: [], resumeStep: "a1", createdAt: "2026-12-09T10:00:00Z",
};

afterEach(() => vi.restoreAllMocks());

describe("CRVA hub", () => {
  it("shows the empty state when the city has no CRVA", async () => {
    const fetchMock = mockApi({ "GET /crva": () => Response.json([]) });
    renderHub();
    expect(await screen.findByText("Nothing started yet")).toBeInTheDocument();
    expect(calls(fetchMock, "GET", "/crva")).toHaveLength(1);
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument();
  });

  it("lists the city's CRVAs with their status", async () => {
    const fetch = mockApi({ "GET /crva": () => Response.json([draft]) });
    renderHub();
    expect(await screen.findByText("CRVA 2026")).toBeInTheDocument();
    expect(screen.getByText("In progress")).toBeInTheDocument();
    expect(screen.getByText("With Clima")).toBeInTheDocument();
    expect(calls(fetch, "GET", "/crva")).toHaveLength(1);
  });

  it.each(["clima", "manual"] as const)(
    "creates %s only after Continue and sends the matching API consent",
    async (mode) => {
      const fetchMock = mockApi({
        "GET /crva": () => Response.json([]),
        "POST /crva": () => Response.json({ message: "Temporary failure" }, { status: 503 }),
      });
      renderHub();
      const start = await screen.findByRole("button", { name: /Start a new CRVA/ });
      fireEvent.click(start);
      fireEvent.click(screen.getByRole("radio", { name: /^Work with Clima/ }));
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("dialog")).toBeNull();
      fireEvent.click(start);
      const dialog = within(screen.getByRole("dialog"));
      expect(dialog.queryByRole("radio", { checked: true })).toBeNull();
      expect(dialog.getByRole("button", { name: "Continue →" })).toBeDisabled();
      const clima = dialog.getByRole("radio", { name: /^Work with Clima/ });
      expect(clima.closest("label")).toHaveTextContent(
        "By choosing Clima, I consent to AI processing of the documents I upload for this CRVA",
      );
      // Switching away from Clima must leave the manual request without consent.
      fireEvent.click(clima);
      if (mode === "manual") fireEvent.click(dialog.getByRole("radio", { name: /^Work without AI/ }));
      expect(fetchMock.mock.calls.every(([request]) => (request as Request).method === "GET")).toBe(true);
      fireEvent.click(dialog.getByRole("button", { name: "Continue →" }));
      await screen.findByText("We couldn’t start a new CRVA. Please try again.");
      const [post] = calls(fetchMock, "POST", "/crva");
      expect(await post.json()).toMatchObject({ cityId: "city-1", mode, aiConsent: mode === "clima" });
      expect(dialog.getByRole("button", { name: "Continue →" })).toBeEnabled();
    },
  );

  it("names a new CRVA after the city the service knows, not its id", async () => {
    const fetch = mockApi({
      "GET /crva": () => Response.json([]),
      "GET /crva/city": () => Response.json({ name: "Lisboa", boundary: null, population: null, providedSources: [] }),
      "POST /crva": () => Response.json({ message: "Temporary failure" }, { status: 503 }),
    });
    renderHub();
    fireEvent.click(await screen.findByRole("button", { name: /Start a new CRVA/ }));
    await waitFor(() => expect(calls(fetch, "GET", "/crva/city")).toHaveLength(1));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.click(dialog.getByRole("radio", { name: /^Work without AI/ }));
    fireEvent.click(dialog.getByRole("button", { name: "Continue →" }));
    await screen.findByText("We couldn’t start a new CRVA. Please try again.");
    const [post] = calls(fetch, "POST", "/crva");
    expect((await post.json()).title).toMatch(/^Lisboa CRVA \d{4}$/);
  });

  it("shows why the service refused to delete a CRVA", async () => {
    const detail = "Only a draft CRVA can be deleted (status is 'generated')";
    mockApi({
      "GET /crva": () => Response.json([draft]),
      "DELETE /crva/1": () => Response.json({ detail }, { status: 409 }),
    });
    renderHub();
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete CRVA" }));
    expect(await screen.findByText(detail)).toBeInTheDocument();
    expect(screen.getByText("This draft couldn’t be deleted. Refresh the list and try again.")).toBeInTheDocument();
  });
});
