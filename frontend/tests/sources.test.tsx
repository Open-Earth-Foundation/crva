import { testForm } from "./form";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sources } from "@/components/sources";
import type { Crva } from "@/api/client";
import { sourcesApi } from "@/api/sources-api";
import { type SourceCoverage, type SourceDetails, type SourceDocument } from "@domain/sources";
import { taxonomy, details, documentFixture, remoteCoverage } from "./fixtures/source";

vi.mock("@/api/sources-api", () => ({ sourcesApi: vi.fn() }));
// Keep the upload workflow independent of the portal and its focus management.
vi.mock("@/components/dialog", () => ({
  Dialog: ({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) => (
    <section role="dialog" aria-label={title}><h2>{title}</h2><button onClick={onClose}>Close</button>{children}</section>
  ),
}));

const crva: Crva = { ...testForm().crva, id: "assessment-1", resumeStep: null };

let documents: SourceDocument[];
let coverage: SourceCoverage;
let api: ReturnType<typeof sourcesApi>;
const clients: QueryClient[] = [];

beforeEach(() => {
  documents = [];
  coverage = remoteCoverage();
  api = {
    documents: vi.fn(async () => documents),
    coverage: vi.fn(async () => coverage),
    upload: vi.fn(async (file: File, supplied: SourceDetails) => {
      const document = documentFixture({ file: file.name, details: supplied });
      documents = [document, ...documents];
      return document;
    }),
    update: vi.fn(async (_id: string, supplied: SourceDetails) => {
      const document = documentFixture({ details: supplied });
      documents = [document];
      return document;
    }),
    remove: vi.fn(async () => { documents = []; }),
    validate: vi.fn(async () => {
      coverage = remoteCoverage("completed");
      return { status: "running" as const };
    }),
    request: vi.fn(async (request) => {
      coverage.rows[request.coreSource - 1].status = "requested";
      return request;
    }),
  };
  vi.mocked(sourcesApi).mockReturnValue(api);
});

afterEach(() => {
  cleanup();
  clients.forEach((client) => client.clear());
  clients.length = 0;
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function renderSources(mode: "manual" | "clima" = "manual", aiConsent = mode === "clima") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  const onContinue = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <Sources cityId="riverton" crva={{ ...crva, mode, aiConsent }} taxonomy={taxonomy} onExit={vi.fn()} onContinue={onContinue} />
    </QueryClientProvider>,
  );
  return { client, onContinue };
}

async function chooseAndComplete(
  file = new File(["actual-selected-pdf-content"], "my-city-plan.pdf", { type: "application/pdf" }),
) {
  await waitFor(() => expect(screen.getByLabelText("Upload your documents")).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Upload your documents"), { target: { files: [file] } });
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: `Edit details for ${file.name}` }));
  fireEvent.click(screen.getByRole("button", { name: /Autofill the details/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save details" }));
  return file;
}

describe("Sources workflow", () => {
  it("uploads the actual selected PDF with taxonomy IDs and enables manual continuation", async () => {
    const { onContinue } = renderSources();
    await waitFor(() => expect(screen.getByLabelText("Upload your documents")).toBeEnabled());
    fireEvent.change(screen.getByLabelText("Upload your documents"), {
      target: { files: [new File(["image"], "photo.png", { type: "image/png" })] },
    });
    expect(screen.getByRole("alert")).toHaveTextContent("only PDF");
    expect(api.upload).not.toHaveBeenCalled();
    const file = await chooseAndComplete();
    fireEvent.click(screen.getByRole("button", { name: "Add sources" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(api.upload).toHaveBeenCalledWith(
      file,
      expect.objectContaining({ title: "My city plan", area: "riverton_city", covers: [4, 5, 6] }),
    );
    expect(screen.getByText("5 of 13 essential requirements covered")).toBeInTheDocument();
    const next = screen.getByRole("button", { name: "Start with what I have →" });
    expect(next).toBeEnabled();
    fireEvent.click(next);
    expect(onContinue).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: /Validate source coverage/ })).not.toBeInTheDocument();
  });

  it("keeps selected files and metadata available after an upload error, then retries", async () => {
    vi.mocked(api.upload).mockRejectedValueOnce(new Error("Temporary upload failure"));
    renderSources();
    const file = await chooseAndComplete();
    fireEvent.click(screen.getByRole("button", { name: "Add sources" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Temporary upload failure");
    expect(within(screen.getByRole("dialog")).getByText(file.name)).toBeInTheDocument();
    expect(screen.getByText("✓ Details complete")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add sources" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(api.upload).toHaveBeenCalledTimes(2);
  });

  it("keeps a Clima assessment without consent on the manual path", async () => {
    documents = [documentFixture()];
    renderSources("clima", false);
    await screen.findByText("Without AI");
    expect(screen.queryByRole("button", { name: /Validate source coverage/ })).toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: "Start with what I have →" })).toBeEnabled());
    expect(api.validate).not.toHaveBeenCalled();
  });

  it("requires Clima validation and polls until completion", async () => {
    documents = [documentFixture()];
    vi.mocked(api.validate).mockImplementation(async () => {
      coverage = remoteCoverage("running");
      return { status: "running" };
    });
    renderSources("clima");
    const validate = await screen.findByRole("button", { name: /Validate source coverage/ });
    expect(screen.getByRole("button", { name: "Start with what I have →" })).toBeDisabled();
    fireEvent.click(validate);
    await screen.findByRole("button", { name: "Validating…" });
    coverage = remoteCoverage("completed");
    await waitFor(() => expect(screen.getByRole("button", { name: "Start with what I have →" })).toBeEnabled(), { timeout: 2500 });
    expect(api.coverage).toHaveBeenCalledTimes(3);
  });

  it("allows continuation with unverified declarations without showing false confirmation", async () => {
    documents = [documentFixture({ latestRun: { runId: "failed", status: "failed", error: "No evidence found" } })];
    coverage = remoteCoverage("completed");
    coverage.rows[4] = { ...coverage.rows[4], status: "covered", matchedDocs: ["doc-1"] };
    const { onContinue } = renderSources("clima");
    const region = await screen.findByRole("region", { name: "Your documents table" });
    expect(within(region).getAllByText("Not verified")).toHaveLength(3);
    expect(within(region).queryByLabelText("Matched in demo data")).not.toBeInTheDocument();
    expect(screen.getByText("2 of 13 essential requirements covered")).toBeInTheDocument();
    expect(screen.queryByText(/every declared source confirmed/)).not.toBeInTheDocument();
    expect(screen.getByText(/rather than reading your PDF/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start with what I have →" }));
    expect(onContinue).toHaveBeenCalledOnce();
  });

  it("edits metadata, invalidates a prior check, and recomputes coverage after removal", async () => {
    documents = [documentFixture()];
    coverage = remoteCoverage("completed");
    renderSources("clima");
    fireEvent.click(await screen.findByRole("button", { name: "Edit details for My city plan" }));
    fireEvent.change(screen.getByLabelText("Title *"), { target: { value: "Edited city plan" } });
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(api.update).toHaveBeenCalledWith("doc-1", expect.objectContaining({ title: "Edited city plan" }));
    expect(screen.getByRole("button", { name: "Start with what I have →" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Remove Edited city plan" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove document" }));
    await waitFor(() => expect(screen.getByText("2 of 13 essential requirements covered")).toBeInTheDocument());
    expect(api.remove).toHaveBeenCalledWith("doc-1");
  });

  it("saves an explicit demo source request without sending email", async () => {
    renderSources();
    await waitFor(() => expect(screen.getByLabelText("Upload your documents")).toBeEnabled());
    fireEvent.click(screen.getAllByRole("button", { name: "Ava Patel (Health dpt.)" })[0]);
    expect(screen.getByText(/No email is sent/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save demo request" }));
    expect(await screen.findByText("Requested")).toBeInTheDocument();
    expect(api.request).toHaveBeenCalledWith(expect.objectContaining({ coreSource: 3, toEmail: "ava.patel@riverton.example" }));
  });

  it("accepts actual files dropped into the upload dialog and keeps valid files after an invalid drop", async () => {
    renderSources();
    await waitFor(() => expect(screen.getByLabelText("Upload your documents")).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Demo only · try sample documents" }));
    const dropArea = screen.getByRole("group", { name: "Upload files" });
    const file = new File(["actual dropped PDF bytes"], "dropped-plan.pdf", { type: "application/pdf" });
    fireEvent.dragOver(dropArea, { dataTransfer: { files: [file] } });
    fireEvent.drop(dropArea, { dataTransfer: { files: [file] } });
    expect(screen.getByRole("button", { name: "Edit details for dropped-plan.pdf" })).toBeInTheDocument();
    fireEvent.drop(dropArea, { dataTransfer: { files: [new File(["csv"], "invalid.csv", { type: "text/csv" })] } });
    expect(within(screen.getByRole("dialog")).getByRole("alert")).toHaveTextContent("only PDF");
    expect(screen.getByRole("button", { name: "Edit details for dropped-plan.pdf" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit details for dropped-plan.pdf" }));
    fireEvent.click(screen.getByRole("button", { name: /Autofill the details/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    fireEvent.click(screen.getByRole("button", { name: "Add sources" }));
    await waitFor(() => expect(api.upload).toHaveBeenCalledWith(file, expect.objectContaining({ title: "Dropped plan" })));
  });

  it("describes horizontally scrollable tables and gives document actions distinct names", async () => {
    documents = [
      documentFixture(),
      documentFixture({ documentId: "doc-2", file: "second.pdf", details: { ...details, title: "Second plan" } }),
    ];
    renderSources();
    const region = await screen.findByRole("region", { name: "Your documents table" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(region).toHaveAccessibleDescription("Swipe or scroll sideways for coverage and document actions →");
    expect(screen.getByRole("region", { name: "Essential sources checklist table" })).toHaveAccessibleDescription("Swipe or scroll sideways to see every checklist column →");
    expect(within(region).getByRole("button", { name: "Edit details for My city plan" })).toBeInTheDocument();
    expect(within(region).getByRole("button", { name: "Edit details for Second plan" })).toBeInTheDocument();
  });

  it("explains that removing a source does not automatically flag or rewrite demo drafts", async () => {
    documents = [documentFixture()];
    coverage = remoteCoverage("completed");
    renderSources("clima");
    fireEvent.click(await screen.findByRole("button", { name: "Remove My city plan" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(
      "Review any answers that relied on it. This demo does not automatically flag or update existing drafts.",
    );
    expect(dialog).not.toHaveTextContent("are flagged");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(api.remove).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Remove My city plan" })).toBeInTheDocument();
  });
});
