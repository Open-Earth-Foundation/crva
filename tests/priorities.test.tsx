import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { PrioritySteps } from "@/components/priorities";
import { prioritiesDemo } from "@/lib/crva/priorities-demo";
import {
  movePriority,
  priorityList,
  riskNames,
  riskIssues,
  reassessRiskChanges,
} from "@/lib/crva/priorities-model";
import { prioritiesComplete } from "@/lib/crva/priorities-progress";
import type { Answer, AssessmentForm, Factor, Risk, Taxonomy } from "@/lib/crva/workflow";

const taxonomy = {
  hazards: [
    { id: "extreme_heat", label: "Extreme Heat" },
    { id: "river_flood", label: "River Flood" },
    { id: "pluvial_flood", label: "Pluvial / Surface Flood" },
  ],
  groupOptions: [
    { id: "older_people", label: "Older people" },
    { id: "people_in_poverty", label: "People in poverty" },
    { id: "informal_workers", label: "Informal workers" },
  ],
  keySectors: [
    {
      id: "critical_infrastructure",
      label: "Critical infrastructure",
      subSectors: [
        { id: "energy", label: "Energy" },
        { id: "transport", label: "Transport" },
      ],
    },
  ],
  factorCategories: [
    { id: "service", label: "Services" },
    { id: "physical_environmental", label: "Physical & environmental" },
    { id: "governmental", label: "Government" },
    { id: "socio_economic", label: "Social & economic" },
  ],
  levels: [
    { id: "low", label: "Low", description: "Small effects." },
    { id: "medium", label: "Medium", description: "Local disruption." },
    { id: "high", label: "High", description: "Serious harm." },
  ],
} as Taxonomy;
const answer = (value: unknown): Answer => ({ value, origin: "user", confirmed: true, edited: true });
const risks: Risk[] = Array.from({ length: 5 }, (_, i) => ({
  id: `risk_${i + 1}`,
  name: `Risk ${i + 1}`,
  hazardId: "extreme_heat",
  groupIds: ["older_people"],
  sectorIds: [],
  basisCells: [],
  cascading: false,
  linkedRiskIds: [],
}));

function makeForm(overrides: Partial<AssessmentForm> = {}) {
  const form = {
    step: "e2",
    clima: false,
    taxonomy,
    adaptiveFactors: [],
    keyRisks: risks,
    priorityRiskIds: [],
    suggestions: [],
    documents: [],
    answers: {
      "b12.riverton_city.hazards": answer(["extreme_heat", "river_flood"]),
      "a25.riverton_city.vulnerable_groups": answer(["older_people"]),
      "a24.riverton_city.key_sectors": answer([
        { keySector: "critical_infrastructure", subSectors: ["energy"] },
      ]),
    },
    levels: {},
    set: vi.fn(),
    setLevel: vi.fn(),
    setFactors: vi.fn(),
    setRisks: vi.fn(),
    setPriorities: vi.fn(),
    go: vi.fn(),
    confirm: vi.fn(),
    setSource: vi.fn(),
    ...overrides,
  } as unknown as AssessmentForm;
  form.value = <T,>(key: string, fallback: T) => (form.answers[key]?.value ?? fallback) as T;
  return form;
}

function renderStep(initial: AssessmentForm) {
  let latest = initial;
  function Harness() {
    const [state, update] = useState(initial);
    latest = makeForm({
      ...state,
      set: (key, value) =>
        update((prev) => ({ ...prev, answers: { ...prev.answers, [key]: answer(value) } })),
      setLevel: (key, value) => update((prev) => ({ ...prev, levels: { ...prev.levels, [key]: value } })),
      setFactors: (factors) => update((prev) => ({ ...prev, adaptiveFactors: factors })),
      setRisks: (value) => update((prev) => ({ ...prev, ...reassessRiskChanges(prev, value) })),
      setPriorities: (ids) => update((prev) => ({ ...prev, priorityRiskIds: ids })),
    });
    return <PrioritySteps form={latest} />;
  }
  render(<Harness />);
  return () => latest;
}

describe("adaptation factors", () => {
  it("keeps a new factor local until its name and category are valid", () => {
    const latest = renderStep(makeForm({ step: "d1", keyRisks: [] }));
    fireEvent.click(screen.getAllByRole("button", { name: "+ Add a factor" })[0]);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Add factor" })).toBeDisabled();
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Factor name" }), {
      target: { value: "Warning service" },
    });
    expect(latest().adaptiveFactors).toEqual([]);
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Category" }), {
      target: { value: "service" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add factor" }));
    expect(latest().adaptiveFactors).toEqual([
      {
        id: "warning_service",
        name: "Warning service",
        effect: "helps",
        categoryId: "service",
        hazardIds: [],
      },
    ]);
    expect(Object.keys(latest().levels)).toHaveLength(0);
  });

  it("requires four rated factors for each effect", () => {
    const form = makeForm({ step: "d1" });
    const factors: Factor[] = Array.from({ length: 8 }, (_, i) => ({
      id: `factor_${i}`,
      name: `Factor ${i}`,
      categoryId: "service",
      effect: i < 4 ? "helps" : "holds",
      hazardIds: [],
    }));
    form.adaptiveFactors = factors;
    factors.forEach((f) => {
      form.answers[`d1.${f.id}.description`] = answer("Local evidence");
      form.levels[`d1.${f.id}.strength`] = { value: "high" };
    });
    expect(prioritiesComplete(form, "d1")).toBe(true);
    form.adaptiveFactors = factors.slice(1);
    expect(prioritiesComplete(form, "d1")).toBe(false);
    form.adaptiveFactors = factors;
    delete form.levels["d1.factor_1.strength"];
    expect(prioritiesComplete(form, "d1")).toBe(false);
  });
});

describe("key risks", () => {
  it("warns before reassignment, requires fresh ratings and keeps old reasoning only in history", () => {
    const form = makeForm({
      step: "e1",
      clima: true,
      keyRisks: [risks[0]],
      priorityRiskIds: ["risk_1"],
      suggestions: [
        {
          key: "e1.risk_1.today",
          kind: "evidence",
          value: "Old heat evidence",
          citation: null,
          noEvidence: false,
        },
      ],
      levels: {
        "e1.risk_1.today": { value: "high", reason: "Previous heat judgement" },
        "e1.risk_1.in_2050": { value: "high" },
      },
    });
    form.answers["e1.risk_1.description"] = answer("Heat sends residents to hospital.");
    form.answers["e1.risk_1.why_today"] = answer("Previous heat judgement");
    form.answers["e2.risk_1.why_it_matters"] = answer("Previous heat priority reason");
    const latest = renderStep(form);
    fireEvent.click(screen.getByRole("button", { name: "Edit Risk 1" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Hazard" }), {
      target: { value: "river_flood" },
    });
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Saving clears both risk levels");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Risk description" }), {
      target: { value: "Flooding displaces residents." },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save and reassess" }));
    expect(latest().levels["e1.risk_1.today"].value).toBe("");
    expect(latest().levels["e1.risk_1.in_2050"].value).toBe("");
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
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Risk name" }), {
      target: { value: "Future river flood displacement" },
    });
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Hazard" }), {
      target: { value: "river_flood" },
    });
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
        step: "e1",
        go,
        keyRisks: [
          {
            ...risks[0],
            hazardId: "river_flood",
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
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Risk name" }), {
      target: { value: "Heat illness" },
    });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Risk description" }), {
      target: { value: "Heat affects older residents." },
    });
    expect(save).toBeDisabled();
    expect(latest().keyRisks).toEqual([]);
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Hazard" }), {
      target: { value: "extreme_heat" },
    });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Older people" }));
    fireEvent.click(save);
    expect(latest().keyRisks[0]).toMatchObject({
      id: "heat_illness",
      hazardId: "extreme_heat",
      groupIds: ["older_people"],
      sectorIds: [],
      cascading: false,
      linkedRiskIds: [],
    });
    expect(latest().value("e1.heat_illness.description", "")).toBe("Heat affects older residents.");
    expect(latest().levels).toEqual({});
  });

  it("removes a risk from priorities and cascading references", () => {
    const latest = renderStep(
      makeForm({
        step: "e1",
        keyRisks: [{ ...risks[0], cascading: true, linkedRiskIds: ["risk_2"] }, risks[1]],
        priorityRiskIds: ["risk_2", "risk_1"],
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove Risk 2" }));
    expect(latest().keyRisks.map((r) => r.id)).toEqual(["risk_1"]);
    expect(latest().keyRisks[0].linkedRiskIds).toEqual([]);
    expect(latest().priorityRiskIds).toEqual(["risk_1"]);
  });
});

describe("priority selection and ranking", () => {
  it.each([false, true])("starts without a selected or numbered priority (Clima: %s)", (clima) => {
    const latest = renderStep(makeForm({ clima }));
    expect(screen.getByText("0 of 5 selected")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox").every((checkbox) => !(checkbox as HTMLInputElement).checked)).toBe(
      true,
    );
    expect(screen.queryByText(/^#\d+$/)).not.toBeInTheDocument();
    expect(latest().priorityRiskIds).toEqual([]);
  });

  it("starts with no priorities, saves the city’s selection and preserves reasons when unchecked", () => {
    const latest = renderStep(makeForm());
    expect(screen.getByText("0 of 5 selected")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Select at least 5 risks to complete the ranking. You can save fewer and generate a draft with gaps.",
      ),
    ).toBeInTheDocument();
    risks.forEach((r) => fireEvent.click(screen.getByRole("checkbox", { name: `Select ${r.name}` })));
    expect(prioritiesComplete(latest(), "e2")).toBe(false);
    risks.forEach((r) =>
      fireEvent.change(screen.getByRole("textbox", { name: `Why ${r.name} matters` }), {
        target: { value: "Affects local residents." },
      }),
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
    expect(screen.getByRole("textbox", { name: "Why Risk 1 matters" })).toHaveValue(
      "Our community chose this priority.",
    );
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

  it("ignores stale priority ids and never counts duplicates", () => {
    const form = makeForm({ priorityRiskIds: ["risk_1", "deleted", "risk_1"] });
    expect(priorityList(form).map((r) => r.id)).toEqual(["risk_1"]);
    expect(movePriority(["risk_1", "risk_2"], "missing", 0)).toEqual(["risk_1", "risk_2"]);
  });
});

describe("explicit priority demo", () => {
  it("adds the missing fourth helping factor and supplies all ratings", () => {
    const form = makeForm({
      step: "d1",
      adaptiveFactors: [
        {
          id: "parks_and_green_corridors",
          name: "My parks",
          effect: "helps",
          categoryId: "physical_environmental",
          hazardIds: [],
        },
      ],
      answers: { "d1.parks_and_green_corridors.description": answer("City edit") },
      levels: { "d1.parks_and_green_corridors.strength": { value: "low", reason: "Local judgement" } },
    });
    prioritiesDemo(form);
    const factors = vi.mocked(form.setFactors).mock.calls[0][0];
    expect(factors.filter((f) => f.effect === "helps")).toHaveLength(4);
    expect(factors.filter((f) => f.effect === "holds")).toHaveLength(4);
    expect(factors.find((f) => f.id === "parks_and_green_corridors")?.name).toBe("My parks");
    expect(form.setLevel).not.toHaveBeenCalledWith(
      "d1.parks_and_green_corridors.strength",
      expect.anything(),
    );
    expect(form.set).not.toHaveBeenCalledWith("d1.parks_and_green_corridors.description", expect.anything());
  });

  it("fills five priorities on request while preserving the city’s first choice", () => {
    const form = makeForm({ step: "e2", priorityRiskIds: ["risk_5"] });
    prioritiesDemo(form);
    expect(form.setPriorities).toHaveBeenCalledWith(["risk_5", "risk_1", "risk_2", "risk_3", "risk_4"]);
  });

  it("accepts a valid N/A factor without demanding its hidden description", () => {
    const form = makeForm({ step: "d1" });
    form.set = (key, value) => {
      form.answers[key] = answer(value);
    };
    form.setLevel = (key, value) => {
      form.levels[key] = value;
    };
    form.setFactors = (value) => {
      form.adaptiveFactors = value;
    };
    prioritiesDemo(form);
    const factor = form.adaptiveFactors[0];
    delete form.answers[`d1.${factor.id}.description`];
    form.levels[`d1.${factor.id}.strength`] = { value: "N/A", naReason: "This factor does not apply here." };
    expect(prioritiesComplete(form, "d1")).toBe(true);
  });

  it("requires selected-priority reasons and the demo supplies them for existing risks", () => {
    const form = makeForm({ step: "e2" });
    form.set = (key, value) => {
      form.answers[key] = answer(value);
    };
    form.setLevel = (key, value) => {
      form.levels[key] = value;
    };
    form.setPriorities = (value) => {
      form.priorityRiskIds = value;
    };
    prioritiesDemo(form);
    expect(prioritiesComplete(form, "e2")).toBe(true);
    form.answers["e2.risk_1.why_it_matters"] = answer("");
    expect(prioritiesComplete(form, "e2")).toBe(false);
  });

  it.each([false, true])(
    "completes the D/E sample journey with supplied or manual risks (Clima: %s)",
    (clima) => {
      const form = makeForm({ step: "d1", clima, keyRisks: clima ? risks : [] });
      form.answers["b12.riverton_city.hazards"] = answer(["extreme_heat", "river_flood", "pluvial_flood"]);
      form.answers["a25.riverton_city.vulnerable_groups"] = answer([
        "older_people",
        "people_in_poverty",
        "informal_workers",
      ]);
      form.set = (key, value) => {
        form.answers[key] = answer(value);
      };
      form.setLevel = (key, value) => {
        form.levels[key] = value;
      };
      form.setFactors = (value) => {
        form.adaptiveFactors = value;
      };
      form.setRisks = (value) => {
        form.keyRisks = value;
      };
      form.setPriorities = (value) => {
        form.priorityRiskIds = value;
      };
      prioritiesDemo(form);
      expect(prioritiesComplete(form, "d1")).toBe(true);
      form.step = "e1";
      prioritiesDemo(form);
      expect(prioritiesComplete(form, "e1")).toBe(true);
      form.step = "e2";
      prioritiesDemo(form);
      expect(prioritiesComplete(form, "e2")).toBe(true);
    },
  );
});

describe("custom groups and changed assessment links", () => {
  it("maps a custom group to a valid API group while retaining its name and impact links", () => {
    const form = makeForm({ step: "e1", keyRisks: [] });
    form.answers["a25.riverton_city.vulnerable_groups"] = answer(["custom_fishers"]);
    form.answers["a25.riverton_city.custom_groups"] = answer([
      { id: "custom_fishers", label: "River fishers" },
    ]);
    const latest = renderStep(form);
    fireEvent.click(screen.getByRole("button", { name: "+ Add a risk" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Risk name" }), {
      target: { value: "Lost fishing income" },
    });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Risk description" }), {
      target: { value: "Flooding stops fishing." },
    });
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Hazard" }), {
      target: { value: "river_flood" },
    });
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
    const form = makeForm({
      step: "e1",
      keyRisks: [{ ...risks[0], hazardId: "pluvial_flood", groupIds: [], sectorIds: ["transport"] }],
    });
    renderStep(form);
    expect(riskIssues(form, form.keyRisks[0])).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Update risk links" })).toBeInTheDocument();
    expect(prioritiesComplete(form, "e1")).toBe(false);
  });
});
