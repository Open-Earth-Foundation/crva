import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Report } from "@/components/report";
import { reportCsv, reportExport } from "@domain/report-model";
import { unknownCity, choose } from "./form";
import { makeProps } from "./fixtures/report";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("Reporting screens", () => {
  it("keeps stale report exports available but blocks readiness until explicit regeneration", () => {
    const props = makeProps({ screen: "gcom", changed: ["sources"], onGenerate: vi.fn() });
    render(<Report {...props} />);
    expect(screen.getByText("Source documents changed — generate a new report")).toBeVisible();
    expect(screen.getByRole("button", { name: "Mark ready to report" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Generate new version" }));
    expect(props.onGenerate).toHaveBeenCalledTimes(1);
    expect(props.onReady).not.toHaveBeenCalled();
  });
  it("disables a readiness confirmation already open when sources change", () => {
    const props = makeProps({ screen: "gcom" });
    const view = render(<Report {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark ready to report" }));
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("button", { name: "Confirm ready to report" })).toBeEnabled();
    view.rerender(<Report {...props} changed={["sources"]} />);
    expect(screen.getByRole("button", { name: "Confirm ready to report" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm ready to report" }));
    expect(props.onReady).not.toHaveBeenCalled();
  });
  it("renders the selected version with a complete report contents list and actual priorities", () => {
    const props = makeProps();
    render(<Report {...props} />);
    expect(screen.getByRole("heading", { name: /How climate change puts Riverton/ })).toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: "Contents" })).getAllByRole("link")).toHaveLength(10);
    expect(screen.getByRole("heading", { name: "6. Priority risks" })).toBeInTheDocument();
    expect(screen.getAllByText(/Heat illness among older people/).length).toBeGreaterThan(0);
    expect(screen.queryByText("Power cuts during heatwaves")).not.toBeInTheDocument();
  });

  it.each(["report", "report-public", "report-reviewer"] as const)("shows nothing about Riverton for a city without data (%s)", (view) => {
    const props = makeProps({ screen: view });
    props.form.city = unknownCity;
    props.form.crva.title = "Kraków CRVA";
    render(<Report {...props} />);
    expect(document.body).not.toHaveTextContent(/Riverton|Meridia|342,000|Census|OEF/);
    if (view === "report") expect(screen.getByText(/population has not been provided/)).toBeInTheDocument();
  });

  it("switches report views and versions through the shell callbacks", async () => {
    const props = makeProps();
    render(<Report {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Public" }));
    expect(props.form.go).toHaveBeenCalledWith("report-public");
    await choose(screen.getByRole("combobox", { name: "Report version" }), /^1\b/);
    expect(props.selectVersion).toHaveBeenCalledWith(1);
  });

  it("opens the report contents and closes it after choosing a section", () => {
    render(<Report {...makeProps()} />);
    const contents = screen.getByRole("button", { name: "Contents" });
    expect(contents).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(contents);
    expect(contents).toHaveAttribute("aria-expanded", "true");
    const section = within(screen.getByRole("navigation", { name: "Contents" })).getByRole("link", { name: "6. Priority risks" });
    section.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(section);
    expect(contents).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps all hazard answers available behind the compact reviewer summary", () => {
    const props = makeProps({ screen: "report-reviewer" });
    props.form.levels["b22.medium.extreme_heat.likelihood"] = { value: "high" };
    render(<Report {...props} />);
    const summary = screen.getByRole("region", { name: "Climate hazard summary" });
    expect(summary).toHaveAttribute("tabindex", "0");
    expect(within(summary).getAllByRole("columnheader")).toHaveLength(5);
    const details = screen.getByText(/More hazard details/).closest("details")!;
    expect(details).not.toHaveAttribute("open");
    fireEvent.click(within(details).getByText(/More hazard details/));
    expect(details).toHaveAttribute("open");
    expect(within(details).getByText("Probability in 2050")).toBeInTheDocument();
    expect(within(details).getByText("High")).toBeInTheDocument();
    expect(within(details).getByText("2030s")).toBeInTheDocument();
    expect(within(details).getByText("Older people")).toBeInTheDocument();
  });

  it("prints expanded reviewer details and restores their collapsed state", () => {
    render(<Report {...makeProps({ screen: "report-reviewer" })} />);
    const details = screen.getByText(/More hazard details/).closest("details")!;
    const print = vi.spyOn(window, "print").mockImplementation(() => { expect(details).toHaveAttribute("open"); });
    fireEvent.click(screen.getByRole("button", { name: "PDF" }));
    expect(print).toHaveBeenCalledOnce();
    expect(details).not.toHaveAttribute("open");
  });

  it("requires deliberate confirmation before marking a ready current version", () => {
    const props = makeProps({ screen: "gcom" });
    render(<Report {...props} />);
    expect(props.onReady).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Mark ready to report" }));
    const dialog = screen.getByRole("dialog"), confirm = within(dialog).getByRole("button", { name: "Confirm ready to report" });
    expect(confirm).toBeDisabled();
    expect(props.onReady).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("checkbox"));
    fireEvent.click(confirm);
    expect(props.onReady).toHaveBeenCalledOnce();
  });

  it.each([true, false])("blocks handoff independently for incomplete or historical reports (current: %s)", current => {
    const props = makeProps({ screen: "gcom", current });
    if (current) props.progress = { ...props.progress, missing: ["b12"], ready: false };
    render(<Report {...props} />);
    expect(screen.getByRole("button", { name: "Mark ready to report" })).toBeDisabled();
    if (current) expect(screen.getByRole("button", { name: /Hazards today: required inputs/ })).toBeEnabled();
    else expect(screen.queryByRole("button", { name: /Hazards today: required inputs/ })).not.toBeInTheDocument();
    expect(props.onReady).not.toHaveBeenCalled();
  });

  it("does not claim that a ready handoff was submitted or published", () => {
    const props = makeProps({ screen: "submitted" });
    props.version = { ...props.version, readyAt: "2026-12-15T11:00:00Z" };
    render(<Report {...props} />);
    expect(screen.getByRole("heading", { name: "Ready to report" })).toBeInTheDocument();
    expect(screen.getByText(/No submission to GCoM has been made/)).toBeInTheDocument();
    expect(screen.queryByText(/GCoM-RV/)).not.toBeInTheDocument();
    expect(screen.getByText("This assessment is now locked")).toBeInTheDocument();
  });

  it("excludes private notes, source documents and AI drafts from the public profile and export", () => {
    const props = makeProps({ screen: "report-public" });
    render(<Report {...props} />);
    expect(screen.queryByText("PRIVATE EVIDENCE NOTE")).not.toBeInTheDocument();
    expect(screen.queryByText("PRIVATE AI DRAFT")).not.toBeInTheDocument();
    expect(screen.queryByText("Confidential source title")).not.toBeInTheDocument();
    const exported = JSON.stringify(reportExport(props));
    expect(exported).not.toMatch(/PRIVATE|Confidential|confidential\.pdf|adaptiveFactors|sourceLink/);
    expect(exported).toContain("Heat illness among older people");
  });

  it("keeps reviewer delivery controls disabled and identifies the version preview", () => {
    const props = makeProps({ screen: "report-reviewer" });
    render(<Report {...props} />);
    expect(screen.getByText(/Reviewer preview · version 2/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send to city" })).toBeDisabled();
    expect(screen.getByLabelText("Comment for the city")).toBeDisabled();
    expect(screen.getByText("Not available · no submission")).toBeInTheDocument();
  });

  it("downloads a real JSON file and opens the browser print dialog for PDF", () => {
    const objectUrl = vi.fn(() => "blob:report-test"),
      revokeUrl = vi.fn(),
      click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined),
      print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: objectUrl, revokeObjectURL: revokeUrl }));
    const props = makeProps();
    render(<Report {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /Download ▾/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "JSON" }));
    expect(objectUrl).toHaveBeenCalledWith(expect.any(Blob));
    expect(click).toHaveBeenCalledOnce();
    const anchor = click.mock.instances[0] as HTMLAnchorElement;
    expect(anchor.download).toBe("riverton-crva-v2.json");
    fireEvent.click(screen.getByRole("button", { name: /Download ▾/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: /PDF/ }));
    expect(print).toHaveBeenCalledOnce();
  });

  it("copies only the existing page address when sharing", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<Report {...makeProps()} />);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    expect(await screen.findByRole("button", { name: "✓ Link copied" })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(window.location.href);
  });

  it("uses entered future and sector summaries in the written report", () => {
    const props = makeProps();
    for (const [key, value] of [
      ["c21.medium.summary", "Future groups summary"], ["c22.medium.summary", "Future sectors summary"],
      ["c12.riverton_city.summary", "Current sectors summary"],
    ])
      props.form.answers[key] = { value, origin: "user", confirmed: true, edited: false };
    render(<Report {...props} />);
    expect(screen.getByText("Future groups summary")).toBeInTheDocument();
    expect(screen.getByText("Future sectors summary")).toBeInTheDocument();
    expect(screen.getByText("Current sectors summary")).toBeInTheDocument();
  });

  it("excludes unconfirmed names and selections from every public representation", () => {
    const props = makeProps({ screen: "report-public" });
    props.form.answers["e1.riverton_city.key_risks"].confirmed = false;
    props.form.answers["a25.riverton_city.vulnerable_groups"].confirmed = false;
    props.form.answers["b12.riverton_city.hazards"].confirmed = false;
    render(<Report {...props} />);
    const article = document.querySelector("[data-report-document]")!;
    expect(article.textContent).not.toContain("Heat illness among older people");
    expect(article.textContent).not.toContain("Older people");
    const exported = JSON.stringify(reportExport(props));
    expect(exported).not.toMatch(/Heat illness|Older people|extreme_heat/);
    expect(reportCsv(props)).not.toContain("Heat illness");
  });

  it("redacts internal source identifiers from report content and export formats", () => {
    const props = makeProps();
    props.form.levels["b12.extreme_heat.likelihood"].reason = "From Confidential source title (confidential.pdf)";
    props.form.answers["c21.medium.summary"] = { value: "See Confidential source title", origin: "user", confirmed: true, edited: false };
    render(<Report {...props} />);
    expect(document.querySelector("[data-report-document]")!.textContent).not.toMatch(/Confidential source title|confidential\.pdf/);
    expect(JSON.stringify(reportExport(props))).not.toMatch(/Confidential source title|confidential\.pdf/);
    const reviewer = reportExport({ ...props, screen: "report-reviewer" });
    expect(reviewer).toHaveProperty("sources", []);
    expect(JSON.stringify(reviewer)).not.toContain("PRIVATE EVIDENCE NOTE");
  });

  it("identifies unknowns in the reporting preview without claiming external acceptance", () => {
    const props = makeProps({ screen: "gcom" });
    props.form.levels["b12.extreme_heat.likelihood"] = { value: "dont_know" };
    render(<Report {...props} />);
    expect(screen.getByRole("heading", { name: "Explicit unknown answers" })).toBeInTheDocument();
    expect(screen.getByText(/does not verify whether GCoM accepts an unknown answer/)).toBeInTheDocument();
    expect(screen.getByText("Unknown")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark ready to report" })).toBeEnabled();
    expect(screen.queryByText(/Likelihood: no level chosen/)).not.toBeInTheDocument();
  });
});
