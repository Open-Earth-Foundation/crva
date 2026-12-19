import { testForm } from "./form";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Review } from "@/components/assessment/review";
import type { Progress } from "@domain/progress";
import { parts, required, type AssessmentForm } from "@domain/workflow";

function makeForm(): AssessmentForm {
  return testForm({
    clima: true, coverage: { total: 13, covered: 7, rows: [], validation: "completed" },
    answers: {
      "b12.heat.description": {
        value: "Heat description to review", origin: "aiDraft", confirmed: false, edited: false,
        sourceLink: "Climate report",
      },
    },
    terms: { confirmed: true, mappings: [] },
  });
}

function makeProgress(overrides: Partial<Progress> = {}): Progress {
  return {
    complete: parts.flatMap((part) => part.steps).filter(required),
    missing: [], unconfirmed: ["b12.heat.description"], ready: false,
    progress: parts.map((part) => ({
      ...part, total: part.steps.filter(required).length, done: part.steps.filter(required).length, percent: 100,
    })),
    ...overrides,
  };
}

afterEach(cleanup);

describe("assessment review progress", () => {
  it("shows completed steps separately and confirms drafts only on request", () => {
    const form = makeForm();
    render(<Review form={form} progress={makeProgress()} onGenerate={vi.fn()} pending={false} />);
    const progress = within(screen.getByRole("region", { name: "Progress by part" }));
    expect(progress.getAllByText("✓ All required done")).toHaveLength(5);
    expect(progress.queryByText(/draft/i)).not.toBeInTheDocument();
    for (const bar of progress.getAllByRole("progressbar"))
      expect(bar).toHaveAttribute("value", bar.getAttribute("max"));
    expect(
      within(screen.getByRole("region", { name: "Answers to confirm" })).getByRole("button", {
        name: "Review 1 draft for Climate hazards",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/confirm the remaining drafts before preparing your CRVA for GCoM/)).toBeInTheDocument();
    expect(form.confirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Review 1 draft for Climate hazards" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("Heat description to review")).toBeInTheDocument();
    expect(dialog.getByText("Climate report")).toBeInTheDocument();
    expect(form.confirm).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Confirm answer" }));
    expect(form.confirm).toHaveBeenCalledExactlyOnceWith("b12.heat.description");
  });

  it("shows genuine missing required inputs instead of declaring the part complete", () => {
    const form = makeForm(), progress = makeProgress({ missing: ["a1"], unconfirmed: [] });
    progress.progress = progress.progress.map((part) => part.id === "A" ? { ...part, done: part.total - 1, percent: 75 } : part);
    render(<Review form={form} progress={progress} onGenerate={vi.fn()} pending={false} />);
    const section = within(screen.getByRole("region", { name: "Progress by part" }));
    expect(section.getByText("3/4 done · Required items missing")).toBeInTheDocument();
    expect(section.getAllByText("✓ All required done")).toHaveLength(4);
    expect(section.getByRole("progressbar", { name: "Required steps completed for City context" })).toHaveAttribute("value", "3");
    fireEvent.click(section.getByRole("button", { name: "Edit City context" }));
    expect(form.go).toHaveBeenCalledWith("a1");
    expect(screen.queryByRole("region", { name: "Answers to confirm" })).not.toBeInTheDocument();
  });
});
