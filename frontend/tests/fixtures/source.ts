import { emptyTaxonomy } from "../form";
import { type SourceCoverage, type SourceDetails, type SourceDocument } from "@domain/sources";
import type { Taxonomy } from "@domain/workflow";

export const essentialSources = Array.from({ length: 13 }, (_, index) => ({
  n: index + 1,
  name: [
    "Official city boundary", "Population census", "Life expectancy data", "National climate framework",
    "Existing city plans", "Records of past climate events", "Weather observations", "Climate projections to 2050",
    "Key sectors and assets", "Social vulnerability data", "Evidence of past impacts", "Institutional capacity",
    "Expert input",
  ][index],
  helper: "Ava Patel (Health dpt.)", usualNames: ["Official records"],
}));
export const taxonomy: Taxonomy = {
  ...emptyTaxonomy, essentialSources,
  areas: [{ id: "riverton_city", label: "Riverton (city)", scope: "city" }, { id: "country", label: "Meridia (country)", scope: "wider" }],
  languages: [{ id: "en", label: "English" }],
  licences: [{ id: "public", label: "Public · can be shared", shareable: true }],
};
export const details: SourceDetails = {
  title: "My city plan", publisher: "City team", year: 2023, area: "riverton_city", language: "en",
  licence: "public", covers: [4, 5, 6],
};
export const documentFixture = (overrides: Partial<SourceDocument> = {}): SourceDocument => ({
  documentId: "doc-1", version: 1, file: "my-city-plan.pdf", details: { ...details },
  checks: [{ kind: "year", ok: true, message: "Published recently enough." }], latestRun: null, ...overrides,
});
export const remoteCoverage = (validation: SourceCoverage["validation"] = "idle"): SourceCoverage => ({
  covered: 2, total: 13, validation,
  rows: essentialSources.map((source) => ({ ...source, status: source.n <= 2 ? "provided" : "pending", matchedDocs: [], notFoundIn: [] })),
});
