import { testForm, emptyTaxonomy } from "../form";
import { vi } from "vitest";
import type { ReportProps } from "@domain/result-view";

export function makeProps(overrides: Partial<ReportProps> = {}): ReportProps {
  const form = testForm({
    step: "a1",
    taxonomy: {
      ...emptyTaxonomy, licences: [{ id: "internal", label: "Internal", shareable: false }],
      hazards: [{ id: "extreme_heat", label: "Extreme Heat" }],
      groupOptions: [{ id: "older_people", label: "Older people" }],
      levels: ["very_low", "low", "medium", "high", "very_high", "dont_know"].map((id) => ({
        id,
        label: id.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase()),
        description: "",
      })),
      timescales: [{ id: "2030s", label: "2030s" }],
    },
    documents: [
      {
        documentId: "private-doc", file: "confidential.pdf",
        details: { title: "Confidential source title", covers: [], licence: "internal" }, checks: [],
        latestRun: null, version: 1,
      },
    ],
    suggestions: [{ key: "b12.extreme_heat.description", kind: "field", value: "PRIVATE AI DRAFT", citation: null, noEvidence: false }],
    answers: {
      "b12.riverton_city.hazards": { value: ["extreme_heat"], origin: "city", confirmed: true, edited: false },
      "a25.riverton_city.vulnerable_groups": { value: ["older_people"], origin: "city", confirmed: true, edited: false },
      "b22.medium.extreme_heat.timescale": { value: "2030s", origin: "city", confirmed: true, edited: false },
    },
    levels: {
      "b12.extreme_heat.likelihood": { value: "medium", reason: "PRIVATE EVIDENCE NOTE" },
      "b12.extreme_heat.frequency": { value: "medium" }, "b12.extreme_heat.intensity": { value: "high" },
      "b22.medium.extreme_heat.frequency": { value: "high" },
      "b22.medium.extreme_heat.intensity": { value: "high" },
      "c11.extreme_heat.older_people.impact": { value: "high" }, "e1.heat_illness.today": { value: "medium" },
      "e1.heat_illness.in_2050": { value: "high" },
    },
    terms: { mappings: [], confirmed: true }, adaptiveFactors: [],
    keyRisks: [
      {
        id: "heat_illness", name: "Heat illness among older people", hazardId: "extreme_heat",
        groupIds: ["older_people"], sectorIds: [], basisCells: [], cascading: false, linkedRiskIds: [],
      },
    ],
    priorityRiskIds: ["heat_illness"], coverage: { rows: [], total: 13, covered: 2, validation: "idle" },
    versions: [
      { version: 2, createdAt: "2026-12-15T10:00:00Z", readyAt: null, unconfirmed: [] },
      { version: 1, createdAt: "2026-12-14T10:00:00Z", readyAt: null, unconfirmed: [] },
    ],
  });
  form.answers["e1.riverton_city.key_risks"] = { value: form.keyRisks, origin: "user", confirmed: true, edited: false };
  return {
    form, progress: { complete: [], missing: [], unconfirmed: [], progress: [], ready: true },
    version: form.versions[0], selectVersion: vi.fn(), current: true, screen: "report", onReady: vi.fn(),
    pending: false, ...overrides,
  };
}
