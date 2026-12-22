import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as downloads from "@/lib/download";
import { Dashboard } from "@/components/results";
import { BarChart, HazardSummary, ImpactHeatmap, RiskMatrix } from "@/components/results/charts";
import { i18n } from "@/i18n";
import { hiapHandoff } from "@domain/results-model";
import type { Progress } from "@domain/progress";
import { partTitle, parts } from "@domain/workflow";
import { unknownCity } from "./form";
import { answer, currentVersion, makeForm } from "./fixtures/results";
import { documentFixture } from "./fixtures/source";

function progress(ready = false): Progress {
  return {
    complete: ["a1"], missing: ready ? [] : ["e1"], unconfirmed: [], ready,
    progress: parts.map((part) => ({ ...part, title: partTitle(part.id), done: 0, total: part.steps.length, percent: 0 })),
  };
}

function renderDashboard(form = makeForm(), current = true, saved = currentVersion) {
  const selectVersion = vi.fn();
  render(<Dashboard form={form} progress={progress()} version={saved} current={current} changed={[]} selectVersion={selectVersion} />);
  return { form, selectVersion };
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("dashboard interactions", () => {
  it("requires a new report after source changes and exposes an explicit generation action", () => {
    const form = makeForm(), generate = vi.fn();
    const props = { form, progress: progress(true), version: currentVersion, current: true, selectVersion: vi.fn(), onGenerate: generate };
    const view = render(<Dashboard {...props} changed={["sources"]} />);
    const notice = within(screen.getByRole("status"));
    expect(notice.getByText("Source documents changed — generate a new report")).toBeVisible();
    expect(screen.queryByText("✓ Ready to report")).not.toBeInTheDocument();
    for (const button of screen.getAllByRole("button", { name: "Report to GCoM →" })) expect(button).toBeDisabled();
    fireEvent.click(notice.getByRole("button", { name: "Review current answers" }));
    expect(form.go).toHaveBeenCalledWith("review");
    fireEvent.click(notice.getByRole("button", { name: "Generate new version" }));
    expect(generate).toHaveBeenCalledTimes(1);
    view.rerender(<Dashboard {...props} changed={[]} version={{ ...currentVersion, version: 3 }} />);
    expect(screen.queryByText("Source documents changed — generate a new report")).not.toBeInTheDocument();
    expect(screen.getByText("✓ Ready to report")).toBeVisible();
  });
  it.each([
    [["answers"], "Answers changed — generate a new report"],
    [["answers", "sources"], "Answers and source documents changed — generate a new report"],
    [null, "This report could not be checked for later changes"],
  ] as const)("blocks reporting and says what changed after the version (%s)", (changed, title) => {
    render(<Dashboard form={makeForm()} progress={progress(true)} version={currentVersion} current selectVersion={vi.fn()}
      changed={changed && [...changed]} />);
    expect(within(screen.getByRole("status")).getByText(title)).toBeVisible();
    for (const button of screen.getAllByRole("button", { name: "Report to GCoM →" })) expect(button).toBeDisabled();
  });

  it("follows a language change and keeps marking what gets worse by 2050", async () => {
    i18n.addResourceBundle("pl", "results", { "at-a-glance": "W skrócie", "in-2050": "w 2050 r.", "how-likely-2": "Jak prawdopodobne" });
    try {
      const { form } = renderDashboard();
      expect(screen.getByRole("region", { name: "At a glance" })).toBeInTheDocument();
      await act(async () => { await i18n.changeLanguage("pl"); });
      expect(screen.getByRole("region", { name: "W skrócie" })).toBeInTheDocument();
      cleanup();
      render(<HazardSummary form={form} />);
      expect(screen.getByRole("img", { name: /Extreme Heat: Jak prawdopodobne w 2050 r./ })).toBeInTheDocument();
      expect(screen.getByText("very high ↑")).toBeInTheDocument();
    } finally {
      await act(async () => { await i18n.changeLanguage("en"); });
      i18n.removeResourceBundle("pl", "results");
    }
  });

  it("shows nothing about Riverton for a city without data", () => {
    const form = makeForm({ city: unknownCity });
    form.crva.title = "Kraków CRVA";
    renderDashboard(form);
    const about = within(screen.getByText("Assessment area").closest("div")!);
    expect(about.getByText("Not provided")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/Riverton|342,000|provided by OEF/);
  });

  it("selects a matrix risk and switches today/2050 without changing any saved inputs", () => {
    const { form } = renderDashboard();
    fireEvent.click(screen.getByRole("button", { name: /Risk 2: Heat power cuts/ }));
    expect(screen.getByRole("heading", { name: "Heat power cuts" })).toBeInTheDocument();
    const control = screen.getByRole("group", { name: "Risk matrix: today or 2050" });
    fireEvent.click(within(control).getByRole("button", { name: "2050" }));
    expect(screen.getByRole("group", { name: "Risk matrix in 2050" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Risk 2: Heat power cuts/ })).toHaveAttribute("aria-pressed", "true");
    expect(form.setLevel).not.toHaveBeenCalled();
    expect(form.set).not.toHaveBeenCalled();
  });

  it("shows N/A and low-confidence indicators in heatmaps with independent year controls", () => {
    renderDashboard();
    expect(within(screen.getByRole("table", { name: "Impact on sectors today" })).getByText("N/A")).toHaveAttribute("title", "Not applicable: Outside the flood zone");
    expect(within(screen.getByRole("table", { name: "Impact on vulnerable groups today" })).getByLabelText("Low confidence")).toBeInTheDocument();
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
    expect(screen.getAllByRole("button", { name: "Add →" }).every((button) => button.hasAttribute("disabled"))).toBe(true);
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
    expect(screen.getAllByRole("button", { name: "Add →" }).every((button) => button.hasAttribute("disabled"))).toBe(true);
    expect(screen.getByRole("button", { name: "See what’s missing →" })).toBeDisabled();
  });

  it("shows the supplied census population and preserves bounded gender shares", () => {
    const form = makeForm();
    form.answers["a22.riverton_city.gender"] = answer({ women: 53, men: 47, otherOrNotReported: "<1", year: 2022 });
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
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected request"));
    const { form } = renderDashboard();
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    expect(within(screen.getByRole("dialog")).getByText(/does not change permissions/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Open HIAP →" }));
    expect(screen.getByText(/No data has been sent/)).toBeInTheDocument();
    expect(within(screen.getByRole("dialog")).getByText("Heat illness among older residents")).toBeInTheDocument();
    const download = vi.spyOn(downloads, "downloadJson").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: "Download handoff JSON" }));
    expect(download).toHaveBeenCalledWith(expect.objectContaining({ version: 2 }), "crva-hiap-version-2.json");
    expect(form.setPriorities).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("gives HIAP only the ranked risks, without notes, answers or private source names", () => {
    const form = makeForm({ documents: [documentFixture({ file: "secret.pdf", details: { title: "Secret plan", licence: "internal", covers: [] } })] });
    Object.assign(form.keyRisks[0], { name: "Heat illness (Secret plan)", expertNote: "Named clinician" });
    expect(hiapHandoff(form, currentVersion)).toEqual({
      cityId: "riverton", title: form.crva.title, version: 2, generatedAt: currentVersion.createdAt,
      priorityRisks: [{
        rank: 1, name: "Heat illness ([Internal source])", hazard: "Extreme Heat", vulnerableGroups: ["Older people"],
        sectors: [], today: "low", in2050: "high",
      }],
    });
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
      <BarChart label="Rainfall changes" unit="%"
        data={[{ label: "Low", value: -8 }, { label: "Medium", value: null }, { label: "High", value: 12 }]} />,
    );
    expect(screen.getByRole("img", { name: "Rainfall changes" })).toBeInTheDocument();
    expect(container.querySelectorAll("rect")).toHaveLength(2);
    expect(screen.getByLabelText("Medium: Not provided")).toBeInTheDocument();
    expect(container.innerHTML).not.toContain("NaN");
  });
});
