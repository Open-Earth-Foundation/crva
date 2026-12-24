import { fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";

import { Evidence } from "@/components/clima/suggestions";
import { i18n } from "@/i18n";
import type { Suggestion } from "@domain/workflow";
import { testForm } from "./form";

const key = "b12.riverton_city.flood_evidence";
const evidence = (patch: Partial<Suggestion>): Suggestion => ({
  key, kind: "evidence", value: "Floods every spring", noEvidence: false,
  citation: { kind: "document", documentId: "doc-1", page: 12, pageEnd: 14, quote: "Spring floods", label: "Climate Action Plan" },
  ...patch,
});
const show = (item: Suggestion) =>
  render(<I18nextProvider i18n={i18n}><Evidence form={testForm({ clima: true, suggestions: [item] })} name={key} /></I18nextProvider>);

describe("Evidence from the sources", () => {
  it("cites the document and its pages, and opens the passage", () => {
    show(evidence({}));
    expect(screen.getByText("Floods every spring")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Climate Action Plan/ }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Spring floods");
  });

  it("says when nothing was found instead of leaving the box out", () => {
    show(evidence({ noEvidence: true, value: null, citation: null }));
    expect(screen.getByText("No evidence found")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
