import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CrvaHub } from "@/components/crva-hub";
import { i18n } from "@/i18n";

function renderHub() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </I18nextProvider>
  );
  return render(<CrvaHub cityId="city-1" />, { wrapper });
}

afterEach(() => vi.restoreAllMocks());

describe("CRVA hub", () => {
  it("shows the empty state when the city has no CRVA", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json([]));
    renderHub();
    expect(await screen.findByText("No CRVA yet")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument();
  });

  it("lists the city's CRVAs with their status", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json([
        {
          id: "1",
          cityId: "city-1",
          title: "CRVA 2026",
          status: "draft",
          mode: "clima",
          aiConsent: true,
          partProgress: { A: 0, B: 0, C: 0, D: 0, E: 0 },
          changedSinceVersion: [],
          resumeStep: null,
          createdAt: "2026-12-09T10:00:00Z",
        },
      ]),
    );
    renderHub();
    expect(await screen.findByText("CRVA 2026")).toBeInTheDocument();
    expect(screen.getByText("In progress")).toBeInTheDocument();
    expect(screen.getByText("With Clima")).toBeInTheDocument();
  });

  it("calls this app's proxy for the city", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json([]));
    renderHub();
    await screen.findByText("No CRVA yet");
    const request = fetchMock.mock.calls[0][0] as Request;
    expect(new URL(request.url).pathname).toBe("/api/v1/city/city-1/crva/crva");
  });
});
