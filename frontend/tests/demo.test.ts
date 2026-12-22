import { expect, it } from "vitest";
import taxonomy from "../../backend/app/mock/fixtures/riverton/taxonomy.json";
import { climateDemo } from "@/lib/crva/climate-demo";
import { contextDemo } from "@/lib/crva/context-demo";
import { prioritiesDemo } from "@/lib/crva/priorities-demo";
import { progressFor } from "@domain/progress";
import { required, steps, type Taxonomy } from "@domain/workflow";
import { testForm } from "./form";

it("fills in every required step, so the demo can reach the report", () => {
  const form = testForm({ taxonomy: taxonomy as Taxonomy });
  for (const step of steps.filter(required)) {
    form.step = step;
    if (step.startsWith("a")) contextDemo(form);
    else if (/^[bc]/.test(step)) climateDemo(form);
    else prioritiesDemo(form);
  }
  expect(progressFor(form)).toMatchObject({ missing: [], unconfirmed: [], ready: true });
});
