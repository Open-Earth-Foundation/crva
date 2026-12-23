import { renderForm } from "./form";
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PrioritySteps } from "@/components/priorities";
import { riskNames, riskIssues } from "@domain/priorities-model";
import { prioritiesComplete } from "@domain/priorities-progress";
import type { AssessmentForm } from "@domain/workflow";
import { answer, risks, makeForm } from "./fixtures/priority";

const renderStep = (form: AssessmentForm) => renderForm(PrioritySteps, form);

describe("adaptation factors", () => {
  it("keeps a new factor local until its name and category are valid", () => {
    const latest = renderStep(makeForm({ step: "d1", keyRisks: [] }));
    fireEvent.click(screen.getAllByRole("button", { name: "+ Add a factor" })[0]);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Add factor" })).toBeDisabled();
    fireEvent.change(within(dialog).getByRole("textbox", { name: /^Factor name/ }), { target: { value: "Warning service" } });
    expect(latest().adaptiveFactors).toEqual([]);
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Category" }), { target: { value: "service" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add factor" }));
    expect(latest().adaptiveFactors).toEqual([
      { id: expect.stringMatching(/^warning_service_/), name: "Warning service", effect: "helps", categoryId: "service", hazardIds: [] },
    ]);
    expect(Object.keys(latest().levels)).toHaveLength(0);
  });
});

describe("key risks", () => {
  it("warns before reassignment, requires fresh ratings and keeps old reasoning only in history", () => {
    const form = makeForm({
      step: "e1", clima: true, keyRisks: [risks[0]], priorityRiskIds: ["risk_1"],
      suggestions: [{ key: "e1.risk_1.today", kind: "evidence", value: "Old heat evidence", citation: null, noEvidence: false }],
      levels: { "e1.risk_1.today": { value: "high", reason: "Previous heat judgement" }, "e1.risk_1.in_2050": { value: "high" } },
    });
    form.answers["e1.risk_1.description"] = answer("Heat sends residents to hospital.");
    form.answers["e1.risk_1.why_today"] = answer("Previous heat judgement");
    form.answers["e2.risk_1.why_it_matters"] = answer("Previous heat priority reason");
    const latest = renderStep(form);
    fireEvent.click(screen.getByRole("button", { name: "Edit Risk 1" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Hazard" }), { target: { value: "river_flood" } });
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Saving clears both risk levels");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Risk description" }), {
      target: { value: "Flooding displaces residents." },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save and reassess" }));
    expect(latest().levels).toEqual({});
    expect(latest().value("e2.risk_1.why_it_matters", "")).toBe("");
    expect(screen.getByRole("textbox", { name: "Risk level today — reason" })).toHaveValue("");
    expect(screen.queryByText(/Sources say Old heat evidence/)).not.toBeInTheDocument();
    expect(screen.getByText("Reassessment required · set both levels")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Previous assessments · for reference only"));
    expect(screen.getByText("Previous heat judgement")).toBeInTheDocument();
    expect(screen.getByText("Previous heat priority reason")).toBeInTheDocument();
  });

  it("offers future-only hazards and links the risk only to their applicable period", () => {
    const form = makeForm({ step: "e1", keyRisks: [] });
    form.answers["b12.riverton_city.hazards"] = answer(["extreme_heat"]);
    form.answers["b22.riverton_city.hazards"] = answer(["extreme_heat", "river_flood"]);
    const latest = renderStep(form);
    fireEvent.click(screen.getByRole("button", { name: "+ Add a risk" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox", { name: /^Risk name/ }), { target: { value: "Future river flood displacement" } });
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Hazard" }), { target: { value: "river_flood" } });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Older people" }));
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Risk description" }), {
      target: { value: "Projected flooding puts homes at risk." },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add risk" }));
    expect(latest().keyRisks[0].hazardId).toBe("river_flood");
    expect(latest().keyRisks[0].basisCells).toEqual(["c21.medium.river_flood.older_people.impact"]);
    expect(riskIssues(latest(), latest().keyRisks[0])).toEqual([]);
  });

  it("opens the exact impact behind each risk basis, including its future scenario", () => {
    const go = vi.fn();
    renderStep(
      makeForm({
        step: "e1", go,
        keyRisks: [
          {
            ...risks[0], hazardId: "river_flood",
            basisCells: ["c11.river_flood.older_people.impact", "c21.medium.river_flood.older_people.impact"],
          },
        ],
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^C1.1 River Flood/ }));
    expect(go).toHaveBeenLastCalledWith("c11", "c11.river_flood.older_people.impact");
    fireEvent.click(screen.getByRole("button", { name: /^C2.1 River Flood/ }));
    expect(go).toHaveBeenLastCalledWith("c21", "c21.medium.river_flood.older_people.impact");
  });

  it("does not persist incomplete risk records and requires a real hazard and receptor", () => {
    const latest = renderStep(makeForm({ step: "e1", keyRisks: [] }));
    fireEvent.click(screen.getByRole("button", { name: "+ Add a risk" }));
    const dialog = screen.getByRole("dialog");
    const save = within(dialog).getByRole("button", { name: "Add risk" });
    fireEvent.change(within(dialog).getByRole("textbox", { name: /^Risk name/ }), { target: { value: "Heat illness" } });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Risk description" }), {
      target: { value: "Heat affects older residents." },
    });
    expect(save).toBeDisabled();
    expect(latest().keyRisks).toEqual([]);
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Hazard" }), { target: { value: "extreme_heat" } });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Older people" }));
    fireEvent.click(save);
    const [risk] = latest().keyRisks;
    expect(risk.id).toMatch(/^heat_illness_/);
    expect(risk).toMatchObject({
      hazardId: "extreme_heat", groupIds: ["older_people"], sectorIds: [], cascading: false,
      linkedRiskIds: [],
    });
    expect(latest().value(`e1.${risk.id}.description`, "")).toBe("Heat affects older residents.");
    expect(latest().levels).toEqual({});
  });

  it("removes a risk from priorities and cascading references", () => {
    const latest = renderStep(
      makeForm({
        step: "e1", keyRisks: [{ ...risks[0], cascading: true, linkedRiskIds: ["risk_2"] }, risks[1]],
        priorityRiskIds: ["risk_2", "risk_1"],
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove Risk 2" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Remove this risk?" })).getByRole("button", { name: "Remove" }));
    expect(latest().keyRisks.map((r) => r.id)).toEqual(["risk_1"]);
    expect(latest().keyRisks[0].linkedRiskIds).toEqual([]);
    expect(latest().priorityRiskIds).toEqual(["risk_1"]);
  });
});

describe("priority selection and ranking", () => {
  it.each([false, true])("starts unranked and preserves manual reasons through reselection (Clima: %s)", (clima) => {
    const latest = renderStep(makeForm({ clima }));
    expect(screen.getByText("0 of 5 selected")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox").every((checkbox) => !(checkbox as HTMLInputElement).checked)).toBe(true);
    expect(screen.queryByText(/^#\d+$/)).not.toBeInTheDocument();
    expect(latest().priorityRiskIds).toEqual([]);
    if (clima) return;
    expect(screen.getByText("Select at least 5 risks to complete the ranking. You can save fewer and generate a draft with gaps.")).toBeInTheDocument();
    risks.forEach((r) => fireEvent.click(screen.getByRole("checkbox", { name: `Select ${r.name}` })));
    expect(prioritiesComplete(latest(), "e2")).toBe(false);
    risks.forEach((r) =>
      fireEvent.change(screen.getByRole("textbox", { name: `Why ${r.name} matters` }), { target: { value: "Affects local residents." } }),
    );
    expect(prioritiesComplete(latest(), "e2")).toBe(true);
    fireEvent.change(screen.getByRole("textbox", { name: "Why Risk 1 matters" }), {
      target: { value: "Our community chose this priority." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Move Risk 1 down" }));
    expect(latest().priorityRiskIds).toEqual(["risk_2", "risk_1", "risk_3", "risk_4", "risk_5"]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select Risk 1" }));
    expect(prioritiesComplete(latest(), "e2")).toBe(false);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select Risk 1" }));
    expect(screen.getByRole("textbox", { name: "Why Risk 1 matters" })).toHaveValue("Our community chose this priority.");
  });

  it("offers drag ranking equivalent to the keyboard arrows", () => {
    const latest = renderStep(makeForm({ priorityRiskIds: ["risk_1", "risk_2", "risk_3"] }));
    const row = screen.getByRole("checkbox", { name: "Select Risk 3" }).closest("article")!;
    const target = screen.getByRole("checkbox", { name: "Select Risk 1" }).closest("article")!;
    const dataTransfer = { setData: vi.fn(), getData: () => "risk_3", effectAllowed: "", dropEffect: "" };
    fireEvent.dragStart(row, { dataTransfer });
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });
    expect(latest().priorityRiskIds).toEqual(["risk_3", "risk_1", "risk_2"]);
    expect(screen.getByText("Risk 3 moved to priority 1.")).toBeInTheDocument();
  });
});

describe("custom groups and changed assessment links", () => {
  it("maps a custom group to a valid API group while retaining its name and impact links", () => {
    const form = makeForm({ step: "e1", keyRisks: [] });
    form.answers["a25.riverton_city.vulnerable_groups"] = answer(["custom_fishers"]);
    form.answers["a25.riverton_city.custom_groups"] = answer([{ id: "custom_fishers", label: "River fishers" }]);
    const latest = renderStep(form);
    fireEvent.click(screen.getByRole("button", { name: "+ Add a risk" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox", { name: /^Risk name/ }), { target: { value: "Lost fishing income" } });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Risk description" }), { target: { value: "Flooding stops fishing." } });
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Hazard" }), { target: { value: "river_flood" } });
    expect(within(dialog).getByRole("button", { name: "Add risk" })).toBeDisabled();
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Common group for River fishers" }), {
      target: { value: "informal_workers" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add risk" }));
    const risk = latest().keyRisks[0];
    expect(risk.groupIds).toEqual(["informal_workers"]);
    expect(risk.basisCells).toContain("c11.river_flood.custom_fishers.impact");
    expect(riskNames(latest(), risk).groups).toEqual(["River fishers"]);
    expect(riskIssues(latest(), risk)).toEqual([]);
  });

  it("identifies a removed hazard or sector and offers to resolve the risk links", () => {
    const form = makeForm({ step: "e1", keyRisks: [{ ...risks[0], hazardId: "pluvial_flood", groupIds: [], sectorIds: ["transport"] }] });
    renderStep(form);
    expect(riskIssues(form, form.keyRisks[0])).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Update risk links" })).toBeInTheDocument();
    expect(prioritiesComplete(form, "e1")).toBe(false);
  });
});

describe("removing a risk or a factor", () => {
  it("asks before removing a key risk, and keeps it on cancel", () => {
    const latest = renderStep(makeForm({ step: "e1", keyRisks: [risks[0], risks[1]], priorityRiskIds: ["risk_1", "risk_2"] }));
    fireEvent.click(screen.getByRole("button", { name: `Remove ${risks[0].name}` }));
    const dialog = screen.getByRole("dialog", { name: "Remove this risk?" });
    expect(dialog).toHaveTextContent(`Removing ${risks[0].name} also deletes`);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(latest().keyRisks.map((r) => r.id)).toEqual(["risk_1", "risk_2"]);
    fireEvent.click(screen.getByRole("button", { name: `Remove ${risks[0].name}` }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }));
    expect(latest().keyRisks.map((r) => r.id)).toEqual(["risk_2"]);
    expect(latest().priorityRiskIds).toEqual(["risk_2"]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks before removing an adaptive factor", () => {
    const factor = { id: "warning_1", name: "Warning service", effect: "helps" as const, categoryId: "service", hazardIds: [] };
    const latest = renderStep(makeForm({ step: "d1", keyRisks: [], adaptiveFactors: [factor] }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Warning service" }));
    expect(latest().adaptiveFactors).toHaveLength(1);
    fireEvent.click(within(screen.getByRole("dialog", { name: "Remove this factor?" })).getByRole("button", { name: "Remove" }));
    expect(latest().adaptiveFactors).toEqual([]);
  });
});
