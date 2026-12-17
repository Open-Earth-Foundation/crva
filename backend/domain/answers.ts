import {
  proposedAnswers,
  termsKey,
  type Answer,
  type Factor,
  type Inputs,
  type Level,
  type Risk,
  type Suggestion,
  type Terms,
} from "./workflow";

export const progressKey = "a1.riverton_city.part_progress";
export const factorKey = "d1.riverton_city.factors";
export const riskKey = "e1.riverton_city.key_risks";
const priorityDraft = "e2.riverton_city.priority_draft";
const levelDraftSuffix = ".level_draft";

/** A cleared list must stay empty, even when the service proposes the same items again. */
export function applySuggestions(saved: Inputs, suggestions: Suggestion[]): Inputs {
  if (!suggestions.length) return saved;
  const drafts = proposedAnswers(suggestions);
  const answers = { ...drafts, ...saved.answers };
  let { adaptiveFactors, keyRisks } = saved;
  if (!adaptiveFactors.length && !saved.answers[factorKey] && Array.isArray(drafts[factorKey]?.value)) {
    adaptiveFactors = drafts[factorKey].value.map(
      ({ description, ...factor }: Factor & { description?: string }) => {
        const key = `d1.${factor.id}.description`;
        if (description && !answers[key]) answers[key] = { ...drafts[factorKey], value: description };
        return { ...factor, hazardIds: factor.hazardIds ?? [] };
      },
    );
  }
  if (!keyRisks.length && !saved.answers[riskKey] && Array.isArray(drafts[riskKey]?.value)) {
    keyRisks = drafts[riskKey].value as Risk[];
  }
  if (drafts[factorKey] && !saved.answers[factorKey])
    answers[factorKey] = { ...drafts[factorKey], value: adaptiveFactors };
  if (drafts[riskKey] && !saved.answers[riskKey]) answers[riskKey] = { ...drafts[riskKey], value: keyRisks };
  let terms = saved.terms;
  const proposed = answers[termsKey];
  if (!terms.mappings.length && Array.isArray(proposed?.value)) {
    const mappings = proposed.value.flatMap((item): Terms["mappings"] => {
      if (!item || typeof item.term !== "string") return [];
      const source = suggestions.find(
        (s) => s.key === termsKey && (s.value as { term?: string } | null)?.term === item.term,
      );
      return [
        {
          term: item.term,
          ipccTerm: item.ipccTerm ?? null,
          kind: "riskConcept",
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
    origin: previous?.origin ?? "user",
    confirmed: true,
    edited: !!previous && previous.origin !== "user",
    sourceLink: previous?.sourceLink,
    value,
  };
}

export function changeTerms(inputs: Inputs, terms: Terms): Inputs {
  const prior = inputs.answers[termsKey];
  if (!prior) return { ...inputs, terms };
  const value = terms.mappings.map(({ term, ipccTerm }) => ({ term, ipccTerm }));
  const mapped = { ...prior, value, confirmed: terms.confirmed, edited: false };
  return { ...inputs, terms, answers: { ...inputs.answers, [termsKey]: mapped } };
}

/** The API has no DELETE level and accepts a ranking only once it has five
 * entries. Preserve incomplete input and explicit clears in step-scoped answers. */
export function restoreDrafts<T extends Inputs>(saved: T): T {
  const levels = { ...saved.levels };
  const partial = saved.answers[priorityDraft]?.value;
  const priorityRiskIds = Array.isArray(partial)
    ? partial.filter((id) => saved.keyRisks.some((r) => r.id === id))
    : saved.priorityRiskIds;
  for (const [key, answer] of Object.entries(saved.answers)) {
    if (!key.endsWith(levelDraftSuffix) || !answer.value || typeof answer.value !== "object") continue;
    const draft = answer.value as Level;
    if (typeof draft.value === "string") levels[key.slice(0, -levelDraftSuffix.length)] = draft;
  }
  return { ...saved, levels, priorityRiskIds };
}

export function withLevel(inputs: Inputs, key: string, level: Level): Inputs {
  const draftKey = key + levelDraftSuffix;
  const complete = level.value && (level.value !== "N/A" || level.naReason?.trim());
  const answers =
    complete && !inputs.answers[draftKey]
      ? inputs.answers
      : { ...inputs.answers, [draftKey]: userAnswer(complete ? null : level) };
  return { ...inputs, answers, levels: { ...inputs.levels, [key]: level } };
}

export function withPriorities(inputs: Inputs, ids: string[]): Inputs {
  const answers = { ...inputs.answers, [priorityDraft]: userAnswer(ids.length < 5 ? ids : null) };
  return { ...inputs, answers, priorityRiskIds: ids };
}
