import {
  factorKey, proposedAnswers, riskKey, termsKey, type Answer, type Factor, type Inputs, type Risk, type Suggestion,
  type Taxonomy, type Terms,
} from "./workflow";

type Area = { taxonomy: Pick<Taxonomy, "areas"> };

/** Everything saved about these list items. The service drops the same keys with the items. */
export function withoutItems<T>(entries: Record<string, T>, steps: string[], ids: string[]): Record<string, T> {
  const prefixes = steps.flatMap((step) => ids.map((id) => `${step}.${id}.`));
  return Object.fromEntries(Object.entries(entries).filter(([key]) => !prefixes.some((prefix) => key.startsWith(prefix))));
}

/** A cleared list must stay empty, even when the service proposes the same items again. */
export function applySuggestions(saved: Inputs, suggestions: Suggestion[], area: Area): Inputs {
  if (!suggestions.length) return saved;
  const factorsKey = factorKey(area), risksKey = riskKey(area), mappingsKey = termsKey(area);
  let drafts = proposedAnswers(suggestions);
  const proposedFactors = Array.isArray(drafts[factorsKey]?.value) ? (drafts[factorsKey].value as (Factor & { description?: string })[]) : [];
  const proposedRisks = Array.isArray(drafts[risksKey]?.value) ? (drafts[risksKey].value as Risk[]) : [];
  let { adaptiveFactors, keyRisks } = saved;
  if (!adaptiveFactors.length && !saved.answers[factorsKey] && proposedFactors.length) {
    adaptiveFactors = proposedFactors.map(({ description, ...factor }) => {
      const key = `d1.${factor.id}.description`;
      if (description && !drafts[key]) drafts[key] = { ...drafts[factorsKey], value: description };
      return { ...factor, hazardIds: factor.hazardIds ?? [] };
    });
  }
  if (!keyRisks.length && !saved.answers[risksKey]) keyRisks = proposedRisks;
  // A proposal about an item the city removed must not come back without the item.
  const gone = (proposed: { id: string }[], kept: { id: string }[]) =>
    proposed.map((item) => item.id).filter((id) => !kept.some((item) => item.id === id));
  drafts = withoutItems(drafts, ["d1"], gone(proposedFactors, adaptiveFactors));
  drafts = withoutItems(drafts, ["e1", "e2"], gone(proposedRisks, keyRisks));
  const answers = { ...drafts, ...saved.answers };
  if (drafts[factorsKey] && !saved.answers[factorsKey])
    answers[factorsKey] = { ...drafts[factorsKey], value: adaptiveFactors };
  if (drafts[risksKey] && !saved.answers[risksKey]) answers[risksKey] = { ...drafts[risksKey], value: keyRisks };
  let terms = saved.terms;
  const proposed = answers[mappingsKey];
  if (!terms.mappings.length && Array.isArray(proposed?.value)) {
    const mappings = proposed.value.flatMap((item): Terms["mappings"] => {
      if (!item || typeof item.term !== "string") return [];
      const source = suggestions.find((s) => s.key === mappingsKey && (s.value as { term?: string } | null)?.term === item.term);
      return [
        {
          term: item.term, ipccTerm: item.ipccTerm ?? null, kind: "riskConcept",
          status: item.ipccTerm ? "ok" : "choose",
          where: { documentId: source?.citation?.documentId ?? null, page: source?.citation?.page ?? null },
        },
      ];
    });
    if (mappings.length)
      terms = { mappings, confirmed: proposed.confirmed && mappings.every((m) => !!m.ipccTerm) };
  }
  return { ...saved, adaptiveFactors, keyRisks, terms, answers };
}

export function userAnswer(value: unknown, previous?: Answer): Answer {
  return {
    origin: previous?.origin ?? "user", confirmed: true, edited: !!previous && previous.origin !== "user",
    sourceLink: previous?.sourceLink, value,
  };
}

export function changeTerms(inputs: Inputs, terms: Terms, area: Area): Inputs {
  const key = termsKey(area), prior = inputs.answers[key];
  if (!prior) return { ...inputs, terms };
  const value = terms.mappings.map(({ term, ipccTerm }) => ({ term, ipccTerm }));
  const mapped = { ...prior, value, confirmed: terms.confirmed, edited: false };
  return { ...inputs, terms, answers: { ...inputs.answers, [key]: mapped } };
}

export function changeFactors(inputs: Inputs, adaptiveFactors: Factor[], area: Area): Inputs {
  const removed = inputs.adaptiveFactors.map((f) => f.id).filter((id) => !adaptiveFactors.some((f) => f.id === id));
  const key = factorKey(area);
  return {
    ...inputs, adaptiveFactors, levels: withoutItems(inputs.levels, ["d1"], removed),
    answers: { ...withoutItems(inputs.answers, ["d1"], removed), [key]: userAnswer(adaptiveFactors, inputs.answers[key]) },
  };
}
