import { city, testForm, unknownCity } from "./form";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sources } from "@/components/sources";
import { sourcesApi } from "@/api/sources-api";
import { type SourceCoverage, type SourceDetails, type SourceDocument } from "@domain/sources";
import { taxonomy, details, documentFixture, remoteCoverage } from "./fixtures/source";

vi.mock("@/api/sources-api", () => ({ sourcesApi: vi.fn() }));
let documents: SourceDocument[];
let coverage: SourceCoverage;
let api: ReturnType<typeof sourcesApi>;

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
      coverage = remoteCoverage("running");
      return { status: "running" as const };
    }),
    request: vi.fn(async (request) => {
      coverage.rows[request.coreSource - 1].status = "requested";
      return request;
    }),
  };
  vi.mocked(sourcesApi).mockReturnValue(api);
});

afterEach(() => sessionStorage.clear());

function renderSources(mode: "manual" | "clima" = "manual", { aiConsent = mode === "clima", demo = true, profile = city } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const onContinue = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <Sources cityId="riverton" crva={{ ...testForm().crva, mode, aiConsent }} taxonomy={taxonomy}
        city={profile} demo={demo} onExit={vi.fn()} onContinue={onContinue} />
    </QueryClientProvider>,
  );
  return { onContinue };
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const next = () => button("Start with what I have →");
const upload = () => screen.getByLabelText("Click or drag to upload your documents");
const ready = () => waitFor(() => expect(upload()).toBeEnabled());

function addFile(file: File) {
  for (const name of [`Edit details for ${file.name}`, /Autofill the details/, "Save details", "Add sources"])
    fireEvent.click(button(name));
}

describe("Sources workflow", () => {
  it("rejects images and retries a failed PDF upload with the same file and details", async () => {
    vi.mocked(api.upload).mockRejectedValueOnce(new Error("Temporary upload failure"));
    const { onContinue } = renderSources();
    await ready();
    fireEvent.change(upload(), { target: { files: [new File(["image"], "photo.png", { type: "image/png" })] } });
    expect(screen.getByRole("alert")).toHaveTextContent("only PDF");
    expect(api.upload).not.toHaveBeenCalled();
    const file = new File(["selected-pdf-content"], "my-city-plan.pdf", { type: "application/pdf" });
    fireEvent.drop(upload().closest("label")!, { dataTransfer: { files: [file] } });
    const dialogDrop = within(screen.getByRole("dialog")).getByLabelText("+ Add another PDF").closest("label")!;
    fireEvent.drop(dialogDrop, { dataTransfer: { files: [new File(["csv"], "invalid.csv", { type: "text/csv" })] } });
    expect(within(screen.getByRole("dialog")).getByRole("alert")).toHaveTextContent("only PDF");
    addFile(file);
    expect(await screen.findByRole("alert")).toHaveTextContent("Temporary upload failure");
    expect(screen.getByRole("dialog")).toHaveTextContent(file.name);
    expect(screen.getByText("✓ Details complete")).toBeInTheDocument();
    fireEvent.click(button("Add sources"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.upload).toHaveBeenNthCalledWith(2, file, expect.objectContaining({
      title: "My city plan", area: "riverton_city", covers: [4, 5, 6],
    }));
    expect(screen.getByText("5 of 13 essential requirements covered")).toBeInTheDocument();
    fireEvent.click(next());
    expect(onContinue).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: /Validate source coverage/ })).toBeNull();
  });

  it("shows a PDF at the size limit as 20 MB and rejects one byte more", async () => {
    renderSources();
    await ready();
    const sized = (name: string, size: number) => {
      const file = new File(["pdf"], name, { type: "application/pdf" });
      Object.defineProperty(file, "size", { value: size });
      return file;
    };
    fireEvent.change(upload(), { target: { files: [sized("too-big.pdf", 20_000_001)] } });
    expect(screen.getByRole("alert")).toHaveTextContent("too-big.pdf: the maximum file size is 20 MB.");
    fireEvent.change(upload(), { target: { files: [sized("at-limit.pdf", 20_000_000)] } });
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("PDF · Maximum size 20 MB per document")).toBeInTheDocument();
    expect(dialog.getByText("20 MB")).toBeInTheDocument();
    fireEvent.click(button("Edit details for at-limit.pdf"));
    expect(screen.getByRole("dialog")).toHaveTextContent("at-limit.pdf · 20 MB");
  });

  it("keeps a Clima assessment without consent on the manual path", async () => {
    documents = [documentFixture()];
    renderSources("clima", { aiConsent: false });
    await screen.findByText("Without AI");
    expect(screen.queryByRole("button", { name: /Validate source coverage/ })).toBeNull();
    await waitFor(() => expect(next()).toBeEnabled());
    expect(api.validate).not.toHaveBeenCalled();
  });

  it("waits for validation and allows unverified documents without false confirmation", async () => {
    documents = [documentFixture({ latestRun: { runId: "failed", status: "failed", error: "No evidence found" } })];
    const { onContinue } = renderSources("clima");
    const validate = await screen.findByRole("button", { name: /Validate source coverage/ });
    expect(next()).toBeDisabled();
    fireEvent.click(validate);
    await screen.findByRole("button", { name: "Validating…" });
    coverage = remoteCoverage("completed");
    coverage.rows[4] = { ...coverage.rows[4], status: "covered", matchedDocs: ["doc-1"] };
    await waitFor(() => expect(next()).toBeEnabled(), { timeout: 3000 });
    const region = screen.getByRole("region", { name: "Your documents table" });
    expect(within(region).getAllByText("Not verified")).toHaveLength(3);
    expect(within(region).queryByLabelText("Matched")).not.toBeInTheDocument();
    expect(screen.getByText("2 of 13 essential requirements covered")).toBeInTheDocument();
    expect(screen.queryByText(/every declared source confirmed/)).not.toBeInTheDocument();
    expect(screen.getByText(/Your PDF is not read/)).toBeInTheDocument();
    fireEvent.click(next());
    expect(onContinue).toHaveBeenCalledOnce();
  });

  it("edits metadata, invalidates a prior check, and recomputes coverage after removal", async () => {
    documents = [documentFixture()];
    coverage = remoteCoverage("completed");
    renderSources("clima");
    fireEvent.click(await screen.findByRole("button", { name: "Edit details for My city plan" }));
    fireEvent.change(screen.getByRole("textbox", { name: /^Title/ }), { target: { value: "Edited city plan" } });
    fireEvent.click(button("Save details"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(api.update).toHaveBeenCalledWith("doc-1", expect.objectContaining({ title: "Edited city plan" }));
    expect(next()).toBeDisabled();
    fireEvent.click(button("Remove Edited city plan"));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(
      "Review any answers that relied on it: they are not flagged or updated for you.",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(api.remove).not.toHaveBeenCalled();
    fireEvent.click(button("Remove Edited city plan"));
    fireEvent.click(button("Remove document"));
    await waitFor(() => expect(screen.getByText("2 of 13 essential requirements covered")).toBeInTheDocument());
    expect(api.remove).toHaveBeenCalledWith("doc-1");
  });

  it("saves a source request for an address the city enters, without sending email", async () => {
    renderSources();
    await ready();
    fireEvent.click(screen.getAllByRole("button", { name: "Ava Patel (Health dpt.)" })[0]);
    expect(screen.getByText(/No email is sent/)).toBeInTheDocument();
    expect(button("Save request")).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: /email/i }), { target: { value: "health@city.example" } });
    fireEvent.click(button("Save request"));
    expect(await screen.findByText("Requested")).toBeInTheDocument();
    expect(api.request).toHaveBeenCalledWith(expect.objectContaining({ coreSource: 3, toEmail: "health@city.example" }));
  });

  it("offers sample data only in the demo", async () => {
    renderSources("manual", { demo: false, profile: unknownCity });
    await ready();
    const file = new File(["pdf"], "plan.pdf", { type: "application/pdf" });
    fireEvent.change(upload(), { target: { files: [file] } });
    fireEvent.click(button("Edit details for plan.pdf"));
    expect(screen.queryByRole("button", { name: /Autofill/ })).toBeNull();
    fireEvent.click(button("Back"));
    expect(screen.queryByText(/demo/i)).toBeNull();
    expect(screen.queryByText(/Provided for your city|Demo/)).toBeNull();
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
});
