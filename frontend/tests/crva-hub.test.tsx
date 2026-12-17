import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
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
    expect(await screen.findByText("Nothing started yet")).toBeInTheDocument();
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
    await screen.findByText("Nothing started yet");
    const request = fetchMock.mock.calls[0][0] as Request;
    expect(new URL(request.url).pathname).toBe("/api/v1/city/city-1/crva/crva");
  });

  it("requires an explicit method choice and resets it when cancelled", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json([]));
    renderHub();
    await screen.findByText("Nothing started yet");
    const start = screen.getByRole("button", { name: /Start a new CRVA/ });
    fireEvent.click(start);
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getAllByRole("radio").every((radio) => !(radio as HTMLInputElement).checked)).toBe(true);
    expect(dialog.getByRole("button", { name: "Continue →" })).toBeDisabled();
    expect(dialog.queryByRole("checkbox")).not.toBeInTheDocument();
    fireEvent.click(dialog.getByRole("radio", { name: /^Work with Clima/ }));
    expect(dialog.getByRole("button", { name: "Continue →" })).toBeEnabled();
    fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.every(([request]) => (request as Request).method === "GET")).toBe(true);
    fireEvent.click(start);
    const reopened = within(screen.getByRole("dialog"));
    expect(reopened.getAllByRole("radio").every((radio) => !(radio as HTMLInputElement).checked)).toBe(true);
    expect(reopened.getByRole("button", { name: "Continue →" })).toBeDisabled();
  });

  it.each(["clima", "manual"] as const)(
    "creates %s only after Continue and sends the matching API consent",
    async (mode) => {
      const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (request) => {
        if ((request as Request).method === "POST")
          return Response.json({ message: "Temporary failure" }, { status: 503 });
        return Response.json([]);
      });
      renderHub();
      await screen.findByText("Nothing started yet");
      fireEvent.click(screen.getByRole("button", { name: /Start a new CRVA/ }));
      const dialog = within(screen.getByRole("dialog"));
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
      const requests = fetchMock.mock.calls.map(([request]) => request as Request);
      const post = requests.find((request) => request.method === "POST");
      expect(post).toBeDefined();
      expect(new URL(post!.url).pathname).toBe("/api/v1/city/city-1/crva/crva");
      expect(await post!.json()).toMatchObject({ cityId: "city-1", mode, aiConsent: mode === "clima" });
      expect(dialog.getByRole("button", { name: "Continue →" })).toBeEnabled();
    },
  );
});
