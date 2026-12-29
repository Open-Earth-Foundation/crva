import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";

import { Stepper } from "@/components/assessment/navigation";
import { i18n } from "@/i18n";
import { userAnswer } from "@domain/answers";
import taxonomy from "@fixtures/riverton/taxonomy.json";
import { contextDemo } from "@/lib/crva/context-demo";
import { progressFor } from "@domain/progress";
import { required, steps as allSteps, type AssessmentForm, type Taxonomy } from "@domain/workflow";
import { testForm } from "./form";

function show(screenName: "a1" | "review", options: Partial<AssessmentForm> = {}) {
  const form = testForm({ step: "a1", taxonomy: taxonomy as Taxonomy, ...options });
  render(<I18nextProvider i18n={i18n}><Stepper form={form} progress={progressFor(form)} screen={screenName} /></I18nextProvider>);
  return { form, steps: within(screen.getByRole("navigation", { name: "CRVA steps" })) };
}

/** Part A with every required step answered and confirmed, as the demo fills it. */
function partAFilled(): Pick<AssessmentForm, "answers" | "terms"> {
  const form = testForm({ taxonomy: taxonomy as Taxonomy });
  for (const step of allSteps.filter((s) => s.startsWith("a") && required(s))) {
    form.step = step;
    contextDemo(form);
  }
  return { answers: form.answers, terms: form.terms };
}

describe("The CRVA steps", () => {
  it("marks the current part and goes to a part's first required step", () => {
    const { form, steps } = show("a1");
    const current = steps.getAllByRole("button").find((button) => button.getAttribute("aria-current") === "step");
    expect(current).toHaveTextContent(/^A · /);
    fireEvent.click(steps.getByRole("button", { name: /^B · / }));
    expect(form.go).toHaveBeenCalledWith(expect.stringMatching(/^b/));
  });

  it("signals a part whose count is full but whose Clima drafts still need confirmation", () => {
    const { answers, terms } = partAFilled();
    const description = "a1.riverton_city.description";
    const { steps } = show("a1", { clima: true, terms, answers: { ...answers, [description]: { ...answers[description], confirmed: false } } });
    const partA = steps.getByRole("button", { name: /^A · / });
    expect(partA).toHaveTextContent("4/4");
    expect(partA).toHaveAccessibleName(/Needs confirmation/);
    expect(steps.getByRole("button", { name: /^B · / })).not.toHaveAccessibleName(/Needs confirmation/);
  });

  it("leaves the signal out while a part is still being filled, and once its drafts are confirmed", () => {
    const draft = { ...userAnswer("The whole city."), confirmed: false };
    const partly = show("a1", { clima: true, answers: { "a1.riverton_city.description": draft } });
    expect(partly.steps.getByRole("button", { name: /^A · / })).not.toHaveAccessibleName(/Needs confirmation/);
    cleanup();
    const { steps } = show("a1", { clima: true, ...partAFilled() });
    expect(steps.getByRole("button", { name: /^A · / })).not.toHaveAccessibleName(/Needs confirmation/);
  });

  it("keeps the dashboard closed until a version is generated", () => {
    const { steps } = show("review");
    expect(steps.getByRole("button", { name: /Dashboard/ })).toBeDisabled();
    expect(steps.getByRole("button", { name: /Review/ })).toHaveAttribute("aria-current", "step");
  });
});
