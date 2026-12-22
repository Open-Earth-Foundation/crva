import { expect, it } from "vitest";
import shared from "../../contracts/completeness-cases.json";
import taxonomy from "../../backend/app/mock/fixtures/riverton/taxonomy.json";
import { progressFor } from "@domain/progress";
import { assessmentState, cityArea, type Answer, type Inputs, type Level, type Taxonomy } from "@domain/workflow";

type Case = { name: string; changes: Record<string, unknown>; drafts?: string[]; missingSteps: string[]; unconfirmed: string[] };
const area = cityArea({ taxonomy: taxonomy as Taxonomy });
const named = (key: string) => key.replace("{area}", area);

/** The same reading of a case as `backend/tests/completeness.py`. */
function saved({ changes, drafts = [] }: Case) {
  const merged = { ...shared.complete, ...changes };
  const entries = (name: "answers" | "levels") =>
    Object.entries({ ...shared.complete[name], ...(changes[name] as object | undefined) })
      .filter(([, value]) => value !== null).map(([key, value]) => [named(key), value] as const);
  const draft = new Set(drafts.map(named));
  const answers = Object.fromEntries(entries("answers").map(([key, value]): [string, Answer] => [
    key, { value, origin: draft.has(key) ? "aiDraft" : "user", confirmed: !draft.has(key), edited: false },
  ]));
  const levels = Object.fromEntries(entries("levels")) as Record<string, Level>;
  return assessmentState({ ...merged, answers, levels } as unknown as Inputs, taxonomy as Taxonomy, merged.assisted);
}

it.each((shared.cases as Case[]).map((item) => [item.name, item] as const))("agrees with the service when %s", (_, item) => {
  const { missing, unconfirmed, ready } = progressFor(saved(item));
  expect(missing).toEqual(item.missingSteps);
  expect(unconfirmed.sort()).toEqual(item.unconfirmed.map(named).sort());
  expect(ready).toBe(!item.missingSteps.length && !item.unconfirmed.length);
});
