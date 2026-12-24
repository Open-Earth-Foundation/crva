import { fireEvent, render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";

import { Stepper } from "@/components/assessment/navigation";
import { i18n } from "@/i18n";
import { progressFor } from "@domain/progress";
import { testForm } from "./form";

function show(screenName: "a1" | "review") {
  const form = testForm({ step: "a1" });
  render(<I18nextProvider i18n={i18n}><Stepper form={form} progress={progressFor(form)} screen={screenName} /></I18nextProvider>);
  return { form, steps: within(screen.getByRole("navigation", { name: "CRVA steps" })) };
}

describe("The CRVA steps", () => {
  it("marks the current part and goes to a part's first required step", () => {
    const { form, steps } = show("a1");
    const current = steps.getAllByRole("button").find((button) => button.getAttribute("aria-current") === "step");
    expect(current).toHaveTextContent(/^A · /);
    fireEvent.click(steps.getByRole("button", { name: /^B · / }));
    expect(form.go).toHaveBeenCalledWith(expect.stringMatching(/^b/));
  });

  it("keeps the dashboard closed until a version is generated", () => {
    const { steps } = show("review");
    expect(steps.getByRole("button", { name: /Dashboard/ })).toBeDisabled();
    expect(steps.getByRole("button", { name: /Review/ })).toHaveAttribute("aria-current", "step");
  });
});
