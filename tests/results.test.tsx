import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Dashboard } from "@/components/results";
import { BarChart, ImpactHeatmap, RiskMatrix } from "@/components/results/charts";
import type { Progress } from "@/lib/crva/progress";
import {
  dashboardCsv,
  dashboardRiskEntries,
  dashboardSupporting,
  resultNumber,
  resultLevelLabel,
  resultLevelRank,
} from "@/lib/crva/results-model";
import {
  parts,
  type Answer,
  type AssessmentForm,
  type Risk,
  type Taxonomy,
  type Version,
} from "@/lib/crva/workflow";

vi.mock("@/components/dialog", () => ({
  Dialog: ({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) => (
    <section role="dialog" aria-label={title}>
      <h2>{title}</h2>
      <button aria-label="Close" onClick={onClose}>
        Close
      </button>
      {children}
    </section>
  ),
}));

const answer = (value: unknown): Answer => ({ value, confirmed: true, edited: false, origin: "user" });
const taxonomy: Taxonomy = {
  hazards: [
    { id: "heat", label: "Extreme Heat" },
    { id: "flood", label: "River Flood" },
  ],
  groupOptions: [{ id: "older", label: "Older people" }],
  keySectors: [
    { id: "infrastructure", label: "Infrastructure", subSectors: [{ id: "energy", label: "Energy" }] },
  ],
  levels: ["very_low", "low", "medium", "high", "very_high", "dont_know"].map((id) => ({
    id,
    label: id.replaceAll("_", " "),
    description: "",
  })),
  factorCategories: [{ id: "government", label: "Governmental" }],
  essentialSources: [],
  areas: [],
  languages: [],
  licences: [],
  scenarios: [],
  timescales: [],
  featureEffects: [],
  featureTypes: [],
  ipccTerms: [],
};
const risk = (id: string, name: string, patch: Partial<Risk> = {}): Risk => ({
  id,
  name,
  hazardId: "heat",
  groupIds: ["older"],
  sectorIds: [],
  basisCells: [],
  cascading: false,
  linkedRiskIds: [],
  expertNote: null,
  ...patch,
});
const currentVersion: Version = {
  version: 2,
  createdAt: "2026-12-15T12:00:00Z",
  readyAt: null,
  unconfirmed: [],
};

function makeForm(patch: Partial<AssessmentForm> = {}): AssessmentForm {
  const form: AssessmentForm = {
    cityId: "riverton",
    step: "e2",
    clima: false,
    crva: {
      id: "crva-1",
      cityId: "riverton",
      title: "Riverton CRVA 2026",
      mode: "manual",
      aiConsent: false,
      status: "generated",
      resumeStep: "e2",
      partProgress: {},
      createdAt: "2026-12-01T10:00:00Z",
    },
    taxonomy,
    answers: {
      "b12.riverton_city.hazards": answer(["heat", "flood"]),
      "a25.riverton_city.vulnerable_groups": answer(["older"]),
      "a24.riverton_city.key_sectors": answer([{ keySector: "infrastructure", subSectors: ["energy"] }]),
      "a22.riverton_city.gender": answer({ women: 52, men: 48, year: 2022 }),
      "a22.riverton_city.age_profile": answer({
        year: 2022,
        bands: [
          { band: "0–14", percent: 18 },
          { band: "65+", percent: 22 },
        ],
      }),
      "a22.riverton_city.life_expectancy": answer({ women: 82, men: 76, average: 79 }),
      "e1.older-risk.description": answer("Older residents are more exposed to extreme temperatures."),
      "e2.older-risk.why_it_matters": answer("Protect older residents."),
    },
    levels: {
      "b12.heat.likelihood": { value: "high", reason: "Hot summers", confidence: "high" },
      "b22.medium.heat.likelihood": {
        value: "very_high",
        reason: "More very hot days",
        confidence: "medium",
      },
      "b12.flood.likelihood": { value: "dont_know" },
      "c11.heat.older.impact": { value: "medium", reason: "Hospital visits", confidence: "low" },
      "c21.medium.heat.older.impact": { value: "high", reason: "More hospital visits" },
      "c12.heat.energy.impact": { value: "low" },
      "c22.medium.heat.energy.impact": { value: "very_high" },
      "c12.flood.energy.impact": { value: "N/A", naReason: "Outside the flood zone" },
      "e1.older-risk.today": { value: "low", reason: "The city’s own risk judgement" },
      "e1.older-risk.in_2050": { value: "high" },
      "e1.power-risk.today": { value: "medium" },
      "e1.power-risk.in_2050": { value: "very_high" },
    },
    documents: [],
    coverage: { total: 13, covered: 2, rows: [], validation: "completed" },
    keyRisks: [
      risk("older-risk", "Heat illness among older residents"),
      risk("power-risk", "Heat power cuts", { groupIds: [], sectorIds: ["energy"] }),
      risk("flood-risk", "Flooded substations", { hazardId: "flood", groupIds: [], sectorIds: ["energy"] }),
    ],
    priorityRiskIds: ["older-risk"],
    adaptiveFactors: [],
    terms: { confirmed: false, mappings: [] },
    suggestions: [],
    versions: [currentVersion, { ...currentVersion, version: 1, createdAt: "2026-12-01T12:00:00Z" }],
    value: <T,>(_key: string, fallback: T) => fallback,
    set: vi.fn(),
    confirm: vi.fn(),
    setSource: vi.fn(),
    setLevel: vi.fn(),
    setTerms: vi.fn(),
    setFactors: vi.fn(),
    setRisks: vi.fn(),
    setPriorities: vi.fn(),
    go: vi.fn(),
    ...patch,
  };
  form.value = <T,>(key: string, fallback: T): T => (form.answers[key]?.value ?? fallback) as T;
  return form;
}

function progress(ready = false): Progress {
  return {
    complete: ["a1"],
    missing: ready ? [] : ["e1"],
    unconfirmed: [],
    ready,
    progress: parts.map((part) => ({ ...part, done: 0, total: part.steps.length, percent: 0 })),
  };
}

function renderDashboard(form = makeForm(), current = true, saved = currentVersion) {
  const selectVersion = vi.fn();
  render(
    <Dashboard
      form={form}
      progress={progress()}
      version={saved}
      current={current}
      selectVersion={selectVersion}
    />,
  );
  return { form, selectVersion };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("dashboard result derivation", () => {
  it("places risks using B/C levels independently of the E risk rating", () => {
    const form = makeForm();
    const [entry] = dashboardRiskEntries(form, false);
    expect(entry.x).toBe(2);
    expect(entry.y).toBe(3);
    expect(form.levels["e1.older-risk.today"].value).toBe("low");
    const [future] = dashboardRiskEntries(form, true);
    expect(future.x).toBe(3);
    expect(future.y).toBe(4);
    const absent = dashboardRiskEntries(form, false).find((item) => item.risk.id === "flood-risk");
    expect(absent?.x).toBe(-1);
    expect(absent?.y).toBe(-1);
  });

  it("uses the highest applicable receptor impact while excluding N/A", () => {
    const form = makeForm();
    form.keyRisks[0].sectorIds = ["energy"];
    expect(dashboardRiskEntries(form, true)[0].impactKey).toBe("c22.medium.heat.energy.impact");
    expect(dashboardRiskEntries(form, false)[0].impactKey).toBe("c11.heat.older.impact");
  });

  it("preserves an unknown impact in risk details and exports without assigning matrix coordinates", () => {
    const form = makeForm();
    form.keyRisks[0].sectorIds = ["energy"];
    form.levels["c11.heat.older.impact"] = { value: "dont_know" };
    const entry = dashboardRiskEntries(form, false)[0];
    expect(entry.impact?.value).toBe("dont_know");
    expect(entry.impactKey).toBe("c11.heat.older.impact");
    expect(entry.x).toBe(-1);
    expect(resultLevelRank("dont_know")).toBe(-1);
    expect(resultLevelLabel(form, entry.impact?.value)).toBe("Don’t know");
    expect(resultLevelLabel(form, undefined)).toBe("Not rated");
    expect(dashboardCsv(form)).toContain('"c11.heat.older.impact","Don’t know"');
  });

  it("does not invent chart data and distinguishes zero from an absent figure", () => {
    expect(resultNumber("  ")).toBeNull();
    expect(resultNumber(null)).toBeNull();
    expect(resultNumber({ value: "0" })).toBe(0);
    expect(resultNumber({ value: "1,250" })).toBe(1250);
    expect(resultNumber("not available")).toBeNull();
    expect(dashboardSupporting(makeForm()).every((item) => !item.added)).toBe(true);
  });

  it("quotes CSV content and neutralises spreadsheet formulas", () => {
    const form = makeForm({
      levels: { '=HYPERLINK("bad")': { value: "high", reason: "  =SUM(1,2)", confidence: "low" } },
    });
    expect(dashboardCsv(form)).toContain('"\'=HYPERLINK(""bad"")"');
    expect(dashboardCsv(form)).toContain('"\'  =SUM(1,2)"');
  });
});

describe("dashboard interactions", () => {
  it("requires a new report after source changes and exposes an explicit generation action", () => {
    const form = makeForm(), generate = vi.fn();
    const props = { form, progress: progress(true), version: currentVersion, current: true, selectVersion: vi.fn(), onGenerate: generate };
    const view = render(<Dashboard {...props} sourceStatus="changed" />);
    expect(screen.getByText("Source documents changed — generate a new report")).toBeVisible();
    expect(screen.queryByText("✓ Ready to report")).not.toBeInTheDocument();
    for (const button of screen.getAllByRole("button", { name: "Report to GCoM →" })) expect(button).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Review current answers" }));
    expect(form.go).toHaveBeenCalledWith("review");
    fireEvent.click(screen.getByRole("button", { name: "Generate new version" }));
    expect(generate).toHaveBeenCalledTimes(1);
    view.rerender(<Dashboard {...props} sourceStatus="current" version={{ ...currentVersion, version: 3 }} />);
    expect(screen.queryByText("Source documents changed — generate a new report")).not.toBeInTheDocument();
    expect(screen.getByText("✓ Ready to report")).toBeVisible();
  });
  it("selects a matrix risk and switches today/2050 without changing any saved inputs", () => {
    const { form } = renderDashboard();
    fireEvent.click(screen.getByRole("button", { name: /Risk 2: Heat power cuts/ }));
    expect(screen.getByRole("heading", { name: "Heat power cuts" })).toBeInTheDocument();
    const control = screen.getByRole("group", { name: "Risk matrix: today or 2050" });
    fireEvent.click(within(control).getByRole("button", { name: "2050" }));
    expect(screen.getByRole("group", { name: "Risk matrix in 2050" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Risk 2: Heat power cuts/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(form.setLevel).not.toHaveBeenCalled();
    expect(form.set).not.toHaveBeenCalled();
  });

  it("shows N/A and low-confidence indicators in heatmaps with independent year controls", () => {
    renderDashboard();
    expect(
      within(screen.getByRole("table", { name: "Impact on sectors today" })).getByText("N/A"),
    ).toHaveAttribute("title", "Not applicable: Outside the flood zone");
    expect(
      within(screen.getByRole("table", { name: "Impact on vulnerable groups today" })).getByLabelText(
        "Low confidence",
      ),
    ).toBeInTheDocument();
    const control = screen.getByRole("group", { name: "Impact on vulnerable groups: today or 2050" });
    fireEvent.click(within(control).getByRole("button", { name: "2050" }));
    expect(screen.getByRole("table", { name: "Impact on vulnerable groups in 2050" })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Impact on sectors today" })).toBeInTheDocument();
  });

  it("opens saved versions and makes prior or Ready-to-Report versions read-only", () => {
    const { selectVersion } = renderDashboard(makeForm(), false, { ...currentVersion, version: 1 });
    fireEvent.click(screen.getByRole("button", { name: "View version →" }));
    expect(selectVersion).toHaveBeenCalledWith(2);
    expect(screen.getByText(/This snapshot is read-only/)).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Add →" }).every((button) => button.hasAttribute("disabled")),
    ).toBe(true);
  });

  it("links missing steps to the matching form screen and keeps reporting gated", () => {
    const { form } = renderDashboard();
    expect(screen.getByRole("button", { name: "Report to GCoM →" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "See what’s missing →" }));
    expect(form.go).toHaveBeenCalledWith("review");
    const row = screen.getByText("Sectors & services").closest("li");
    fireEvent.click(within(row!).getByRole("button", { name: "Add →" }));
    expect(form.go).toHaveBeenCalledWith("a24");
    fireEvent.click(screen.getByRole("button", { name: "View report" }));
    expect(form.go).toHaveBeenCalledWith("report");
  });

  it("locks improvement actions for a current version already marked Ready to Report", () => {
    renderDashboard(makeForm(), true, { ...currentVersion, readyAt: "2026-12-15T13:00:00Z" });
    expect(screen.getByText("This version is Ready to Report and is read-only.")).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Add →" }).every((button) => button.hasAttribute("disabled")),
    ).toBe(true);
    expect(screen.getByRole("button", { name: "See what’s missing →" })).toBeDisabled();
  });

  it("shows the supplied census population and preserves bounded gender shares", () => {
    const form = makeForm();
    form.answers["a22.riverton_city.gender"] = answer({
      women: 53,
      men: 47,
      otherOrNotReported: "<1",
      year: 2022,
    });
    renderDashboard(form);
    expect(screen.getByText("342,000 people")).toBeInTheDocument();
    expect(screen.getByText("<1%")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Gender profile:.*Other <1%/ })).toBeInTheDocument();
    expect(screen.getByText(/no exact slice is plotted/)).toBeInTheDocument();
  });

  it("announces the selected age bar for keyboard users", () => {
    renderDashboard();
    fireEvent.keyDown(screen.getByRole("button", { name: "65+: 22%" }), { key: "Enter" });
    expect(screen.getByRole("status")).toHaveTextContent("65+: 22% of residents");
  });

  it("offers honest local share and HIAP previews without external delivery", () => {
    const { form } = renderDashboard();
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    expect(within(screen.getByRole("dialog")).getByText(/does not change permissions/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Open HIAP →" }));
    expect(screen.getByText(/No data has been sent/)).toBeInTheDocument();
    expect(
      within(screen.getByRole("dialog")).getByText("Heat illness among older residents"),
    ).toBeInTheDocument();
    expect(form.setPriorities).not.toHaveBeenCalled();
  });

  it("does not plot unrated risks and provides static, accessible report charts", () => {
    const form = makeForm();
    const { rerender } = render(<RiskMatrix form={form} future={false} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText(/Not plotted: Flooded substations/)).toBeInTheDocument();
    rerender(<ImpactHeatmap form={form} sectors future={false} />);
    expect(screen.getByRole("table", { name: "Impact on sectors today" })).toBeInTheDocument();
  });

  it("handles negative and missing chart values without a fake zero bar", () => {
    const { container } = render(
      <BarChart
        label="Rainfall changes"
        unit="%"
        data={[
          { label: "Low", value: -8 },
          { label: "Medium", value: null },
          { label: "High", value: 12 },
        ]}
      />,
    );
    expect(screen.getByRole("img", { name: "Rainfall changes" })).toBeInTheDocument();
    expect(container.querySelectorAll("rect")).toHaveLength(2);
    expect(screen.getByLabelText("Medium: Not provided")).toBeInTheDocument();
    expect(container.innerHTML).not.toContain("NaN");
  });
});
