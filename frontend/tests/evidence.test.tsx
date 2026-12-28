import { fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";

import riverton from "@fixtures/riverton/suggestions.json";
import { Evidence } from "@/components/clima/suggestions";
import { i18n } from "@/i18n";
import type { Suggestion } from "@domain/workflow";
import { testForm } from "./form";

const key = "c12.extreme_heat.healthcare.impact";
const evidence = (patch: Partial<Suggestion>): Suggestion => ({
  ...(riverton.c12.find((item) => item.key === key) as Suggestion), ...patch,
});
const show = (item: Suggestion) =>
  render(<I18nextProvider i18n={i18n}><Evidence form={testForm({ clima: true, suggestions: [item] })} name={key} /></I18nextProvider>);

describe("Evidence from the sources", () => {
  it("cites the document and its pages once, and opens the passage", () => {
    show(evidence({}));
    expect(screen.getByText("emergency visits rise during heatwaves")).toBeInTheDocument();
    const citation = screen.getByRole("button", { name: /CAP 2020/ });
    expect(citation.textContent?.match(/p\. 26–27/g)).toHaveLength(1);
    fireEvent.click(citation);
    expect(screen.getByRole("dialog")).toHaveTextContent("Emergency visits rise during heatwaves.");
  });

  it("says when nothing was found instead of leaving the box out", () => {
    show(evidence({ noEvidence: true, value: null, citation: null }));
    expect(screen.getByText("No evidence found")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
