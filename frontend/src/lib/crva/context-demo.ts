import { RIVERTON_BOUNDARY } from "@domain/context-model";
import type { AssessmentForm } from "@domain/workflow";
import context from "../../../../backend/app/mock/fixtures/riverton/context.json";

type Sample = { key: string; kind?: string; value: unknown; citation: { label: string } | null };

/** Read the same fictional city as the service, locally and only on request. */
export function contextDemo(form: AssessmentForm) {
  function fill(key: string, value: unknown, source?: string) {
    const current = form.value<unknown>(key, null);
    if (current != null && current !== "" && (!Array.isArray(current) || current.length)) return;
    form.set(key, structuredClone(value));
    if (source && !form.answers[key]?.sourceLink) form.setSource(key, source);
  }
  if (form.step === "a1") {
    fill("a1.riverton_city.description", RIVERTON_BOUNDARY, "City boundary · 2024");
    if (!form.terms.mappings.length) form.setTerms({
      confirmed: true,
      mappings: [{ term: "Threat level", ipccTerm: "hazard", kind: "riskConcept", status: "ok", where: { documentId: null, page: 12 } }],
    });
    return;
  }
  const samples: Sample[] = context[form.step as keyof typeof context] ?? [];
  const lists = new Map<string, unknown[]>();
  for (const { key, kind, value, citation } of samples) {
    if (value == null) continue;
    if (kind === "listItem") lists.set(key, [...(lists.get(key) ?? []), value]);
    else fill(key, value, citation?.label);
  }
  for (const [key, values] of lists) fill(key, values, samples.find(row => row.key === key)?.citation?.label);
}
