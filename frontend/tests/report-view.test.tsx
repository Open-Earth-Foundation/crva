import { reportZip } from "@/components/report/download";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Report } from "@/components/report";
import {
  gcomLevel,
  hazardReportingRows,
  reportCsv,
  reportExport,
  reportGaps,
  reportUnknownAnswers,
} from "@domain/report-model";
import { climateComplete } from "@domain/climate-progress";
import type { ReportProps } from "@domain/result-view";
import type { AssessmentForm } from "@domain/workflow";

function makeProps(overrides: Partial<ReportProps> = {}): ReportProps {
  const form: AssessmentForm = {
    step: "a1",
    cityId: "riverton",
    crva: {
      id: "crva-1",
      title: "Riverton CRVA 2026",
      cityId: "riverton",
      mode: "manual",
      aiConsent: false,
      status: "generated",
      resumeStep: null,
      createdAt: "2026-12-15T10:00:00Z",
      partProgress: {},
    },
    clima: false,
    taxonomy: {
      areas: [],
      essentialSources: [],
      factorCategories: [],
      featureEffects: [],
      featureTypes: [],
      keySectors: [],
      languages: [],
      licences: [{ id: "internal", label: "Internal", shareable: false }],
      scenarios: [],
      hazards: [{ id: "extreme_heat", label: "Extreme Heat" }],
      groupOptions: [{ id: "older_people", label: "Older people" }],
      ipccTerms: [],
      levels: ["very_low", "low", "medium", "high", "very_high", "dont_know"].map((id) => ({
        id,
        label: id.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase()),
        description: "",
      })),
      timescales: [{ id: "2030s", label: "2030s" }],
    },
    documents: [
      {
        documentId: "private-doc",
        file: "confidential.pdf",
        details: { title: "Confidential source title", covers: [], licence: "internal" },
        checks: [],
        latestRun: null,
        version: 1,
      },
    ],
    suggestions: [
      {
        key: "b12.extreme_heat.description",
        kind: "field",
        value: "PRIVATE AI DRAFT",
        citation: null,
        noEvidence: false,
      },
    ],
    answers: {
      "b12.riverton_city.hazards": {
        value: ["extreme_heat"],
        origin: "city",
        confirmed: true,
        edited: false,
      },
      "a25.riverton_city.vulnerable_groups": {
        value: ["older_people"],
        origin: "city",
        confirmed: true,
        edited: false,
      },
      "b22.medium.extreme_heat.timescale": { value: "2030s", origin: "city", confirmed: true, edited: false },
    },
    levels: {
      "b12.extreme_heat.likelihood": { value: "medium", reason: "PRIVATE EVIDENCE NOTE" },
      "b12.extreme_heat.frequency": { value: "medium" },
      "b12.extreme_heat.intensity": { value: "high" },
      "b22.medium.extreme_heat.frequency": { value: "high" },
      "b22.medium.extreme_heat.intensity": { value: "high" },
      "c11.extreme_heat.older_people.impact": { value: "high" },
      "e1.heat_illness.today": { value: "medium" },
      "e1.heat_illness.in_2050": { value: "high" },
    },
    terms: { mappings: [], confirmed: true },
    adaptiveFactors: [],
    keyRisks: [
      {
        id: "heat_illness",
        name: "Heat illness among older people",
        hazardId: "extreme_heat",
        groupIds: ["older_people"],
        sectorIds: [],
        basisCells: [],
        cascading: false,
        linkedRiskIds: [],
      },
    ],
    priorityRiskIds: ["heat_illness"],
    coverage: { rows: [], total: 13, covered: 2, validation: "idle" },
    versions: [
      { version: 2, createdAt: "2026-12-15T10:00:00Z", readyAt: null, unconfirmed: [] },
      { version: 1, createdAt: "2026-12-14T10:00:00Z", readyAt: null, unconfirmed: [] },
    ],
    value: <T,>(key: string, fallback: T) =>
      Object.hasOwn(form.answers, key) ? (form.answers[key].value as T) : fallback,
    set: vi.fn(),
    confirm: vi.fn(),
    setSource: vi.fn(),
    setLevel: vi.fn(),
    setTerms: vi.fn(),
    setFactors: vi.fn(),
    setRisks: vi.fn(),
    setPriorities: vi.fn(),
    go: vi.fn(),
  };
  form.answers["e1.riverton_city.key_risks"] = {
    value: form.keyRisks,
    origin: "user",
    confirmed: true,
    edited: false,
  };
  return {
    form,
    progress: { complete: [], missing: [], unconfirmed: [], progress: [], ready: true },
    version: form.versions[0],
    selectVersion: vi.fn(),
    current: true,
    screen: "report",
    onReady: vi.fn(),
    pending: false,
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Reporting screens", () => {
  it("keeps stale report exports available but blocks readiness until explicit regeneration", () => {
    const props = makeProps({ screen: "gcom", sourceStatus: "changed", onGenerate: vi.fn() });
    render(<Report {...props} />);
    expect(screen.getByText("Source documents changed — generate a new report")).toBeVisible();
    expect(screen.getByRole("button", { name: "Mark ready to report" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Generate new version" }));
    expect(props.onGenerate).toHaveBeenCalledTimes(1);
    expect(props.onReady).not.toHaveBeenCalled();
  });
  it("disables a readiness confirmation already open when sources change", () => {
    const props = makeProps({ screen: "gcom", sourceStatus: "current" });
    const view = render(<Report {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark ready to report" }));
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("button", { name: "Confirm ready to report" })).toBeEnabled();
    view.rerender(<Report {...props} sourceStatus="changed" />);
    expect(screen.getByRole("button", { name: "Confirm ready to report" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm ready to report" }));
    expect(props.onReady).not.toHaveBeenCalled();
  });
  it("renders the selected version with a complete report contents list and actual priorities", () => {
    const props = makeProps();
    render(<Report {...props} />);
    expect(screen.getByRole("heading", { name: /How climate change puts Riverton/ })).toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: "Contents" })).getAllByRole("link")).toHaveLength(
      10,
    );
    expect(screen.getByRole("heading", { name: "6. Priority risks" })).toBeInTheDocument();
    expect(screen.getAllByText(/Heat illness among older people/).length).toBeGreaterThan(0);
    expect(screen.queryByText("Power cuts during heatwaves")).not.toBeInTheDocument();
  });

  it("switches report views and versions through the shell callbacks", () => {
    const props = makeProps();
    render(<Report {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Public" }));
    expect(props.form.go).toHaveBeenCalledWith("report-public");
    fireEvent.change(screen.getByLabelText("Report version"), { target: { value: "1" } });
    expect(props.selectVersion).toHaveBeenCalledWith(1);
  });

  it("opens the report contents and closes it after choosing a section", () => {
    render(<Report {...makeProps()} />);
    const contents = screen.getByRole("button", { name: "Contents" });
    expect(contents).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(contents);
    expect(contents).toHaveAttribute("aria-expanded", "true");
    const section = within(screen.getByRole("navigation", { name: "Contents" })).getByRole("link", {
      name: "6. Priority risks",
    });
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
    const print = vi.spyOn(window, "print").mockImplementation(() => {
      expect(details).toHaveAttribute("open");
    });
    fireEvent.click(screen.getByRole("button", { name: "PDF" }));
    expect(print).toHaveBeenCalledOnce();
    expect(details).not.toHaveAttribute("open");
  });

  it("requires deliberate confirmation before marking a ready current version", () => {
    const props = makeProps({ screen: "gcom" });
    render(<Report {...props} />);
    expect(props.onReady).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Mark ready to report" }));
    const dialog = screen.getByRole("dialog"),
      confirm = within(dialog).getByRole("button", { name: "Confirm ready to report" });
    expect(confirm).toBeDisabled();
    expect(props.onReady).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("checkbox"));
    fireEvent.click(confirm);
    expect(props.onReady).toHaveBeenCalledOnce();
  });

  it("blocks the handoff for missing inputs and historical versions", () => {
    const props = makeProps({
      screen: "gcom",
      current: false,
      progress: { complete: [], missing: ["b12"], unconfirmed: [], progress: [], ready: false },
    });
    render(<Report {...props} />);
    expect(screen.getByRole("button", { name: "Mark ready to report" })).toBeDisabled();
    expect(screen.getByText(/Hazards today: required inputs/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hazards today: required inputs/ })).not.toBeInTheDocument();
    expect(props.onReady).not.toHaveBeenCalled();
  });

  it("does not claim that a ready handoff was submitted or published", () => {
    const props = makeProps({ screen: "submitted" });
    props.version = { ...props.version, readyAt: "2026-12-15T11:00:00Z" };
    render(<Report {...props} />);
    expect(screen.getByRole("heading", { name: "Ready to report" })).toBeInTheDocument();
    expect(screen.getByText(/No submission to GCoM has been made/)).toBeInTheDocument();
    expect(screen.queryByText(/GCoM-RV/)).not.toBeInTheDocument();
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
});

describe("Report data mapping and exports", () => {
  it("includes future-only hazards without reviving stale current ratings", () => {
    const props = makeProps(),
      form = props.form;
    form.taxonomy.hazards.push({ id: "river_flood", label: "River Flood" });
    form.answers["b22.riverton_city.hazards"] = {
      value: ["river_flood"],
      origin: "user",
      confirmed: true,
      edited: false,
    };
    form.levels["b12.river_flood.likelihood"] = { value: "very_high" };
    form.levels["b22.medium.river_flood.likelihood"] = { value: "high" };
    const rows = hazardReportingRows(form);
    expect(rows.find((row) => row.id === "river_flood")).toMatchObject({
      assessedToday: false,
      assessedIn2050: true,
      probability: "Not assessed today",
      probabilityIn2050: "High",
    });
    expect(rows.find((row) => row.id === "extreme_heat")).toMatchObject({
      assessedIn2050: false,
      probabilityIn2050: "Not assessed in 2050",
      frequency: "Not set",
    });
  });

  it("uses entered future and sector summaries in the written report", () => {
    const props = makeProps();
    for (const [key, value] of [
      ["c21.medium.summary", "Future groups summary"],
      ["c22.medium.summary", "Future sectors summary"],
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

  it("does not reveal draft future selections or unconfirmed custom group labels", () => {
    const props = makeProps({ screen: "report-public" });
    props.form.taxonomy.hazards.push({ id: "river_flood", label: "River Flood" });
    props.form.answers["b22.riverton_city.hazards"] = {
      value: ["river_flood"],
      origin: "aiDraft",
      confirmed: false,
      edited: false,
    };
    props.form.answers["a25.riverton_city.vulnerable_groups"].value = ["private_custom_group"];
    props.form.answers["a25.riverton_city.custom_groups"] = {
      value: [{ id: "private_custom_group", label: "Private group label" }],
      origin: "aiDraft",
      confirmed: false,
      edited: false,
    };
    const exported = JSON.stringify(reportExport(props));
    expect(exported).not.toMatch(/River Flood|river_flood|private_custom_group|Private group label/);
    expect(exported).toContain('"assessedIn2050":false');
  });

  it("redacts internal source identifiers from report content and export formats", () => {
    const props = makeProps();
    props.form.levels["b12.extreme_heat.likelihood"].reason =
      "From Confidential source title (confidential.pdf)";
    props.form.answers["c21.medium.summary"] = {
      value: "See Confidential source title",
      origin: "user",
      confirmed: true,
      edited: false,
    };
    render(<Report {...props} />);
    expect(document.querySelector("[data-report-document]")!.textContent).not.toMatch(
      /Confidential source title|confidential\.pdf/,
    );
    expect(JSON.stringify(reportExport(props))).not.toMatch(/Confidential source title|confidential\.pdf/);
    const reviewer = reportExport({ ...props, screen: "report-reviewer" });
    expect(reviewer).toHaveProperty("sources", []);
    expect(JSON.stringify(reviewer)).not.toContain("PRIVATE EVIDENCE NOTE");
  });

  it("maps five levels to GCoM and derives future changes and affected groups", () => {
    expect(["very_low", "low", "medium", "high", "very_high"].map(gcomLevel)).toEqual([
      "Low",
      "Low",
      "Moderate",
      "High",
      "High",
    ]);
    const rows = hazardReportingRows(makeProps().form);
    expect(rows[0]).toMatchObject({
      label: "Heat wave",
      probability: "Moderate",
      consequence: "High",
      frequency: "Increase",
      intensity: "No change",
      when: "2030s",
      groups: ["Older people"],
    });
  });

  it("keeps explicit unknown ratings valid and separate from missing choices and severity", () => {
    const props = makeProps(),
      form = props.form;
    form.answers["b12.extreme_heat.description"] = {
      value: "Observed locally",
      origin: "user",
      confirmed: true,
      edited: false,
    };
    for (const dimension of ["likelihood", "frequency", "intensity"])
      form.levels[`b12.extreme_heat.${dimension}`] = { value: "dont_know" };
    form.levels["c11.extreme_heat.older_people.impact"] = { value: "dont_know" };
    form.levels["e1.heat_illness.today"] = { value: "dont_know" };
    expect(climateComplete(form, "b12")).toBe(true);
    expect(hazardReportingRows(form)[0]).toMatchObject({
      probability: "Unknown",
      consequence: "Unknown",
      frequency: "Unknown",
      intensity: "Unknown",
    });
    expect(reportGaps(props)).toEqual([]);
    expect(reportUnknownAnswers(form)).toHaveLength(5);
    expect(reportCsv(props)).toContain("Don’t know");
    expect(reportExport(props)).toMatchObject({
      completeness: { ready: true },
      dataQuality: { unknownAnswerCount: 5 },
    });
    expect(reportExport({ ...props, screen: "report-public" })).toMatchObject({
      hazards: [{ probability: "Unknown", consequence: "Unknown" }],
      dataQuality: { unknownAnswerCount: 5 },
    });
    form.levels["b12.extreme_heat.intensity"] = { value: "" };
    form.levels["b12.removed_hazard.likelihood"] = { value: "" };
    expect(reportGaps(props).map((gap) => gap.key)).toEqual(["b12.extreme_heat.intensity"]);
    expect(gcomLevel("dont_know")).toBe("Unknown");
    expect(gcomLevel(undefined)).toBe("Not set");
    form.answers["b22.medium.extreme_heat.timescale"].value = "dont_know";
    expect(hazardReportingRows(form)[0].when).toBe("Unknown");
    expect(
      reportUnknownAnswers(form).some((answer) => answer.key === "b22.medium.extreme_heat.timescale"),
    ).toBe(true);
    form.levels["b12.removed_hazard.likelihood"] = { value: "dont_know" };
    expect(reportUnknownAnswers(form).some((answer) => answer.key.includes("removed_hazard"))).toBe(false);
  });

  it("does not infer a maximum consequence when an active receptor impact is unknown", () => {
    const props = makeProps(),
      form = props.form;
    form.taxonomy.keySectors = [
      { id: "services", label: "Services", subSectors: [{ id: "energy", label: "Energy" }] },
    ];
    form.answers["a24.riverton_city.key_sectors"] = {
      value: [{ keySector: "services", subSectors: ["energy"] }],
      origin: "user",
      confirmed: true,
      edited: false,
    };
    form.levels["c12.extreme_heat.energy.impact"] = { value: "dont_know" };
    expect(hazardReportingRows(form)[0].consequence).toBe("Unknown");
    form.levels["c12.extreme_heat.energy.impact"] = { value: "N/A", naReason: "Outside the area" };
    expect(hazardReportingRows(form)[0].consequence).toBe("High");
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

  it("escapes CSV formulas and quotes while respecting priority order", () => {
    const props = makeProps();
    props.form.keyRisks[0].name = '=HYPERLINK("example")';
    const csv = reportCsv(props);
    expect(csv).toContain('"\'=HYPERLINK(""example"")"');
    expect(csv.split("\r\n")).toHaveLength(2);
  });

  it("creates a ZIP whose local file and central directory carry a standard CRC", () => {
    const zip = reportZip([{ name: "sample.txt", text: "123456789" }]);
    const view = new DataView(zip.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(14, true)).toBe(0xcbf43926);
    const size = view.getUint32(18, true),
      nameLength = view.getUint16(26, true);
    expect(new TextDecoder().decode(zip.slice(30 + nameLength, 30 + nameLength + size))).toBe("123456789");
    expect(view.getUint32(zip.length - 22, true)).toBe(0x06054b50);
    expect(view.getUint16(zip.length - 12, true)).toBe(1);
  });
});
