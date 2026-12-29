import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Review } from "@/components/assessment/review";
import { partTitle, parts, required } from "@domain/workflow";
import { testForm } from "./form";

it("separates missing steps from drafts and confirms an answer only after review", () => {
  const key = "b12.heat.description";
  const form = testForm({
    clima: true, answers: {
      [key]: { value: "Heat description", origin: "aiDraft", confirmed: false, edited: false, sourceLink: "Climate report" },
    },
  });
  const progress = parts.map(part => {
    const total = part.steps.filter(required).length;
    return { ...part, title: partTitle(part.id), total, done: part.id === "A" ? total - 1 : total, percent: part.id === "A" ? 75 : 100 };
  });
  render(<Review form={form} onGenerate={vi.fn()} pending={false} progress={{
    progress, missing: ["a1"], unconfirmed: [key], ready: false,
    complete: parts.flatMap(part => part.steps).filter(step => required(step) && step !== "a1"),
  }} />);
  const section = within(screen.getByRole("region", { name: "Progress by part" }));
  expect(section.getByText("3/4 done · Required items missing")).toBeInTheDocument();
  expect(section.getAllByText("✓ All required done")).toHaveLength(4);
  expect(section.queryByText(/draft/i)).toBeNull();
  expect(section.getByRole("progressbar", { name: "Required steps completed for City context" })).toHaveAttribute("aria-valuenow", "3");
  fireEvent.click(section.getByRole("button", { name: "Edit City context" }));
  expect(form.go).toHaveBeenCalledWith("a1");
  fireEvent.click(screen.getByRole("button", { name: "Review 1 draft for Climate hazards" }));
  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveTextContent("Heat description");
  expect(dialog).toHaveTextContent("Climate report");
  expect(form.confirm).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole("button", { name: "Confirm answer" }));
  expect(form.confirm).toHaveBeenCalledExactlyOnceWith(key);
});
