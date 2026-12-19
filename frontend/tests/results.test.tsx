import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as downloads from "@/lib/download";
import { Dashboard } from "@/components/results";
import { BarChart, ImpactHeatmap, RiskMatrix } from "@/components/results/charts";
import type { Progress } from "@domain/progress";
import { parts } from "@domain/workflow";
import { answer, currentVersion, makeForm } from "./fixtures/results";

function progress(ready = false): Progress {
  return {
    complete: ["a1"], missing: ready ? [] : ["e1"], unconfirmed: [], ready,
    progress: parts.map((part) => ({ ...part, done: 0, total: part.steps.length, percent: 0 })),
  };
}

function renderDashboard(form = makeForm(), current = true, saved = currentVersion) {
  const selectVersion = vi.fn();
  render(<Dashboard form={form} progress={progress()} version={saved} current={current} selectVersion={selectVersion} />);
  return { form, selectVersion };
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("dashboard interactions", () => {
  it("requires a new report after source changes and exposes an explicit generation action", () => {
    const form = makeForm(), generate = vi.fn();
    const props = { form, progress: progress(true), version: currentVersion, current: true, selectVersion: vi.fn(), onGenerate: generate };
    const view = render(<Dashboard {...props} sourceStatus="changed" />);
    const notice = within(screen.getByRole("status"));
    expect(notice.getByText("Source documents changed — generate a new report")).toBeVisible();
    expect(screen.queryByText("✓ Ready to report")).not.toBeInTheDocument();
    for (const button of screen.getAllByRole("button", { name: "Report to GCoM →" })) expect(button).toBeDisabled();
    fireEvent.click(notice.getByRole("button", { name: "Review current answers" }));
    expect(form.go).toHaveBeenCalledWith("review");
    fireEvent.click(notice.getByRole("button", { name: "Generate new version" }));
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
    expect(download).toHaveBeenCalledWith({ title: form.crva.title, version: 2, priorityRisks: [form.keyRisks[0]] }, "crva-hiap-version-2.json");
    expect(form.setPriorities).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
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
