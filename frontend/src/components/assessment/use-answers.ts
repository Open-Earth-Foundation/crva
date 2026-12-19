"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { crvaClient, result } from "@/api/client";
import {
  changeTerms,
  factorKey,
  progressKey,
  riskKey,
  userAnswer,
  withLevel,
  withPriorities,
} from "@domain/answers";
import { persist } from "@/api/assessment-api";
import { progressFor } from "@domain/progress";
import { reassessRiskChanges } from "@domain/priorities-model";
import {
  assessmentState,
  termsKey,
  type Answer,
  type AssessmentData,
  type AssessmentForm,
  type Inputs,
  type Step,
} from "@domain/workflow";

export function useAnswers(initial: AssessmentData, saved: Inputs, step?: Step) {
  const { cityId, crva } = initial;
  const api = useMemo(() => crvaClient(cityId), [cityId]);
  const [inputs, setInputs] = useState<Inputs>(initial);
  const [status, setStatus] = useState<"saved" | "saving" | "failed">("saved");
  const latest = useRef<Inputs>(initial);
  const written = useRef(saved);
  const resume = useRef(crva.resumeStep);
  const lastStep = useRef(crva.resumeStep);
  const lastProgress = useRef(saved.answers[progressKey]?.value);
  const request = useRef<Promise<boolean> | null>(null);
  const readonly = crva.status === "ready_to_report";

  // Keep the latest value available synchronously. A demo action can update
  // several dozen fields before React renders the next frame.
  const change = useCallback(
    (update: (prev: Inputs) => Inputs) => {
      if (readonly) return;
      latest.current = update(latest.current);
      setInputs(latest.current);
      setStatus("saving");
    },
    [readonly],
  );

  const flush = useCallback((): Promise<boolean> => {
    if (readonly) return Promise.resolve(true);
    if (request.current) return request.current;
    if (written.current === latest.current && resume.current === lastStep.current)
      return Promise.resolve(true);
    setStatus("saving");
    const save = async () => {
      do {
        const snapshot = latest.current;
        const nextStep = resume.current;
        if (snapshot !== written.current) {
          const summary = progressFor(assessmentState(snapshot, initial.taxonomy, initial.clima));
          const percentages = Object.fromEntries(summary.progress.map((part) => [part.id, part.percent]));
          const changed = JSON.stringify(lastProgress.current) !== JSON.stringify(percentages);
          await persist(api, crva.id, written.current, snapshot, changed ? percentages : undefined);
          lastProgress.current = percentages;
          written.current = snapshot;
        }
        if (nextStep && lastStep.current !== nextStep) {
          await result(
            api.PATCH("/crva/{crva_id}", {
              params: { path: { crva_id: crva.id } },
              body: { resumeStep: nextStep },
            }),
          );
          lastStep.current = nextStep;
        }
      } while (latest.current !== written.current || resume.current !== lastStep.current);
    };
    request.current = save()
      .then(
        () => {
          setStatus("saved");
          return true;
        },
        () => {
          setStatus("failed");
          return false;
        },
      )
      .finally(() => {
        request.current = null;
      });
    return request.current;
  }, [api, crva.id, readonly, initial.taxonomy, initial.clima]);

  useEffect(() => {
    if (readonly || (!step && inputs === initial)) return;
    if (step) resume.current = step;
    const timer = window.setTimeout(() => void flush(), 400);
    return () => window.clearTimeout(timer);
  }, [inputs, step, flush, readonly, initial]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (latest.current !== initial && latest.current !== written.current && !readonly) {
        event.preventDefault();
        event.returnValue = true;
      }
    };
    const persistOnHide = () => {
      if (document.visibilityState === "hidden" && latest.current !== initial) void flush();
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("visibilitychange", persistOnHide);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", persistOnHide);
    };
  }, [flush, readonly, initial]);

  const methods = useMemo(() => {
    function answer(key: string, update: (old: Answer | undefined) => Answer) {
      change((prev) => ({ ...prev, answers: { ...prev.answers, [key]: update(prev.answers[key]) } }));
    }
    return {
      set: (key, value) => answer(key, (old) => userAnswer(value, old)),
      confirm: (key) => {
        if (key === termsKey) {
          change((prev) =>
            changeTerms(prev, {
              ...prev.terms,
              confirmed: prev.terms.mappings.every((mapping) => !!mapping.ipccTerm),
            }),
          );
        } else answer(key, (old) => ({ ...(old ?? userAnswer(null)), confirmed: true }));
      },
      setSource: (key, reference) =>
        answer(key, (old) => ({ ...(old ?? userAnswer(null)), sourceLink: reference })),
      setTerms: (terms) => change((prev) => changeTerms(prev, terms)),
      setLevel: (key, level) => change((prev) => withLevel(prev, key, level)),
      setFactors: (adaptiveFactors) =>
        change((prev) => ({
          ...prev,
          adaptiveFactors,
          answers: { ...prev.answers, [factorKey]: userAnswer(adaptiveFactors, prev.answers[factorKey]) },
        })),
      setRisks: (keyRisks) =>
        change((prev) => {
          const reassessed = reassessRiskChanges(prev, keyRisks);
          const ids = reassessed.priorityRiskIds.filter((id) => keyRisks.some((r) => r.id === id));
          const next =
            ids.length === reassessed.priorityRiskIds.length ? reassessed : withPriorities(reassessed, ids);
          return {
            ...next,
            answers: { ...next.answers, [riskKey]: userAnswer(next.keyRisks, prev.answers[riskKey]) },
          };
        }),
      setPriorities: (ids) => change((prev) => withPriorities(prev, ids)),
    } satisfies Pick<
      AssessmentForm,
      "set" | "confirm" | "setSource" | "setLevel" | "setTerms" | "setFactors" | "setRisks" | "setPriorities"
    >;
  }, [change]);
  return { inputs, methods, flush, status };
}
