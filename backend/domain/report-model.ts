import { climateAllHazards as reportHazards, climateHazards, climateReceptors, hazardIncreases, impactBase, RESULT_LEVELS } from "./climate-model";
import { withoutHistory } from "./priorities-model";
import type { ReportProps } from "./result-view";
import { text } from "./text";
import { areaKey, isStep, riskKey, stepName, type Answer, type AssessmentForm } from "./workflow";

export { RESULT_LEVELS };

export function canShare(form: AssessmentForm, document: AssessmentForm["documents"][number]) {
  return form.taxonomy.licences.find(lic => lic.id === document.details.licence)?.shareable === true;
}

export function redactPrivateSourceNames<T>(form: AssessmentForm, value: T): T {
  const names = form.documents.filter(doc => !canShare(form, doc))
    .flatMap((document) => [document.file, document.details.title])
    .filter((name): name is string => !!name?.trim())
    .sort((a, b) => b.length - a.length);
  const redact = (item: unknown): unknown => {
    if (typeof item === "string")
      return names.reduce((redacted, name) => redacted.replaceAll(name, text("internal-source")), item);
    if (Array.isArray(item)) return item.map(redact);
    if (item && typeof item === "object")
      return Object.fromEntries(Object.entries(item).map(([key, child]) => [key, redact(child)]));
    return item;
  };
  return redact(value) as T;
}

export { reportHazards };

/** Public previews and every public download share this confirmed, narrow projection. */
export function publicReportForm(form: AssessmentForm): AssessmentForm {
  const answers: Record<string, Answer> = {};
  const groupKey = areaKey(form, "a25", "vulnerable_groups"), futureKey = areaKey(form, "b22", "hazards");
  const customKey = areaKey(form, "a25", "custom_groups");
  const allowed = new Set([areaKey(form, "b12", "hazards"), futureKey, groupKey, customKey]);
  for (const [key, answer] of Object.entries(form.answers)) {
    if (answer.confirmed && (allowed.has(key) || /^b22\.medium\.[^.]+\.timescale$/.test(key)))
      answers[key] = { ...answer, sourceLink: null };
  }
  const customGroups = answers[customKey]?.value;
  const allowedGroupIds = new Set(
    [...form.taxonomy.groupOptions, ...(Array.isArray(customGroups) ? customGroups : [])].map((group) => group.id),
  );
  if (answers[groupKey] && Array.isArray(answers[groupKey].value))
    answers[groupKey] = { ...answers[groupKey], value: answers[groupKey].value.filter((id) => allowedGroupIds.has(id)) };
  if (form.answers[futureKey] && !form.answers[futureKey].confirmed)
    answers[futureKey] = { value: [], origin: "user", confirmed: true, edited: false };
  const risksConfirmed = form.answers[riskKey(form)]?.confirmed === true;
  const keyRisks = risksConfirmed ? withoutHistory(form.keyRisks).map((risk) => ({ ...risk, expertNote: null })) : [];
  const riskIds = new Set(keyRisks.map((risk) => risk.id));
  const publicForm = {
    ...form, answers, keyRisks,
    priorityRiskIds: form.priorityRiskIds.filter((id) => riskIds.has(id)),
    documents: [], suggestions: [], adaptiveFactors: [], terms: { mappings: [], confirmed: false },
    value: <T>(key: string, fallback: T) => (answers[key]?.value ?? fallback) as T,
  };
  const hazardIds = new Set(reportHazards(publicForm).map((hazard) => hazard.id));
  const groupIds = new Set(climateReceptors(publicForm, false).map((group) => group.id));
  publicForm.levels = Object.fromEntries(
    Object.entries(form.levels)
      .filter(([key]) => {
        const tokens = key.split(".");
        if (tokens[0] === "b12")
          return hazardIds.has(tokens[1]) && ["likelihood", "frequency", "intensity"].includes(tokens[2]);
        if (tokens[0] === "b22")
          return (tokens[1] === "medium" && hazardIds.has(tokens[2]) && ["likelihood", "frequency", "intensity"].includes(tokens[3]));
        if (tokens[0] === "c11")
          return hazardIds.has(tokens[1]) && groupIds.has(tokens[2]) && tokens[3] === "impact";
        if (tokens[0] === "e1") return riskIds.has(tokens[1]) && ["today", "in_2050"].includes(tokens[2]);
        return false;
      })
      .map(([key, level]) => [key, { value: [...RESULT_LEVELS, "N/A", "dont_know"].includes(level.value) ? level.value : "" }]),
  );
  return {
    ...redactPrivateSourceNames(form, publicForm),
    value: <T>(key: string, fallback: T) => redactPrivateSourceNames(form, publicForm.value(key, fallback)),
  };
}

export function reportLevel(form: AssessmentForm, key: string) {
  const value = form.levels[key]?.value;
  if (value === "dont_know") return text("dont-know");
  return value === "N/A"
    ? text("not-applicable")
    : (form.taxonomy.levels.find((level) => level.id === value)?.label ?? (value ? value.replaceAll("_", " ") : text("not-set")));
}

export function gcomLevel(value?: string) {
  if (value === "dont_know") return text("unknown");
  if (value === "very_low" || value === "low") return text("gcom-low");
  if (value === "medium") return text("gcom-moderate");
  if (value === "high" || value === "very_high") return text("gcom-high");
  return value === "N/A" ? text("not-applicable") : text("not-set");
}

export function reportRisks(form: AssessmentForm) {
  return [...new Set(form.priorityRiskIds)].flatMap((id, index) => {
    const risk = form.keyRisks.find((item) => item.id === id);
    if (!risk) return [];
    return [
      {
        ...risk, rank: index + 1,
        hazard: form.taxonomy.hazards.find((hazard) => hazard.id === risk.hazardId)?.label ?? risk.hazardId,
        today: reportLevel(form, `e1.${id}.today`), future: reportLevel(form, `e1.${id}.in_2050`),
        reason: form.value<string>(`e2.${id}.why_it_matters`, ""),
        whyToday: form.value<string>(`e1.${id}.why_today`, "") || form.levels[`e1.${id}.today`]?.reason || "",
        whyFuture: form.value<string>(`e1.${id}.why_2050`, "") || form.levels[`e1.${id}.in_2050`]?.reason || "",
      },
    ];
  });
}

export function reportAnswerName(form: AssessmentForm, key: string) {
  const tokens = key.split(".");
  const step = tokens[0];
  const title = isStep(step) ? stepName(step) : text("assessment-answer");
  const subjects = [
    ...form.taxonomy.hazards, ...climateReceptors(form, false),
    ...form.taxonomy.keySectors.flatMap((sector) => sector.subSectors),
    ...form.adaptiveFactors.map((factor) => ({ id: factor.id, label: factor.name })),
    ...form.keyRisks.map((risk) => ({ id: risk.id, label: risk.name })),
  ];
  const subject = tokens.slice(1).map((token) => subjects.find((item) => item.id === token)?.label).filter(Boolean);
  const field = (tokens.at(-1) ?? "answer").replaceAll("_", " ");
  return [title, ...new Set(subject), field.charAt(0).toUpperCase() + field.slice(1)].join(" · ");
}

function activeLevel(form: AssessmentForm, key: string) {
  const [step, first, second, third] = key.split(".");
  if (step === "b12") return climateHazards(form).some((h) => h.id === first);
  if (step === "b22") return climateHazards(form, true).some((h) => h.id === second);
  if (["c11", "c12", "c21", "c22"].includes(step)) {
    const future = step.startsWith("c2");
    return (
      climateHazards(form, future).some((h) => h.id === (future ? second : first)) &&
      climateReceptors(form, step.endsWith("2")).some((r) => r.id === (future ? third : second))
    );
  }
  if (step === "d1") return form.adaptiveFactors.some((f) => f.id === first);
  if (step === "e1") return form.keyRisks.some((r) => r.id === first);
  return false;
}

/** An explicit unknown is an answer with uncertain evidence, never a missing choice. */
export function reportUnknownAnswers(form: AssessmentForm) {
  const keys = Object.entries(form.levels).filter(([key, level]) => level.value === "dont_know" && activeLevel(form, key))
    .map(([key]) => key);
  for (const [key, answer] of Object.entries(form.answers)) {
    const tokens = key.split(".");
    if (
      tokens[0] === "b22" && tokens.at(-1) === "timescale" && answer.value === "dont_know" &&
      climateHazards(form, true).some((h) => h.id === tokens[2])
    )
      keys.push(key);
  }
  return keys.map((key) => ({ key, text: `${reportAnswerName(form, key)}: ${text("dont-know")}`, step: key.split(".")[0] }));
}

export function reportGaps({ form, progress }: Pick<ReportProps, "form" | "progress">) {
  return [
    ...progress.missing.map((step) => ({ key: step, text: text("gap-missing", { name: stepName(step) }), step })),
    ...progress.unconfirmed.map((key) => ({
      key, text: text("gap-unconfirmed", { name: reportAnswerName(form, key) }), step: key.split(".")[0],
    })),
  ];
}

/** `impactForm` rates the consequence. A public report passes the full assessment, so it states the same
 * consequence as the official one without publishing the sector ratings behind it. */
export function hazardReportingRows(form: AssessmentForm, impactForm = form) {
  const groups = climateReceptors(form, false);
  const affected = { c11: climateReceptors(impactForm, false), c12: climateReceptors(impactForm, true) };
  const todayIds = new Set(climateHazards(form).map((hazard) => hazard.id));
  const futureIds = new Set(climateHazards(form, true).map((hazard) => hazard.id));
  return reportHazards(form).map((hazard) => {
    const timescale = form.value<string>(`b22.medium.${hazard.id}.timescale`, "");
    const dimensions = ["likelihood", "frequency", "intensity"];
    const current = dimensions.map((dimension) => todayIds.has(hazard.id) ? form.levels[`b12.${hazard.id}.${dimension}`]?.value : undefined,
    );
    const future = dimensions.map((dimension) =>
      futureIds.has(hazard.id) ? form.levels[`b22.medium.${hazard.id}.${dimension}`]?.value : undefined,
    );
    const impacts = todayIds.has(hazard.id)
      ? (["c11", "c12"] as const).flatMap((step) =>
          affected[step].map((receptor) => impactForm.levels[`${impactBase(step, hazard.id, receptor.id)}.impact`]?.value),
        )
      : [];
    const maximum = impacts.includes("dont_know")
      ? "dont_know"
      : (impacts.filter((value) => value && RESULT_LEVELS.includes(value)).sort((a, b) => RESULT_LEVELS.indexOf(b!) - RESULT_LEVELS.indexOf(a!))[0] ??
        (impacts.length && impacts.every((value) => value === "N/A") ? "N/A" : undefined));
    const change = (index: number) => {
      if (current[index] === "dont_know" || future[index] === "dont_know") return text("unknown");
      const before = RESULT_LEVELS.indexOf(current[index] ?? ""), after = RESULT_LEVELS.indexOf(future[index] ?? "");
      return text(before < 0 || after < 0 ? "not-set" : after > before ? "increase" : after < before ? "decrease" : "no-change");
    };
    return {
      id: hazard.id, yours: hazard.label,
      label:
        hazard.id === "extreme_heat" ? text("gcom-heat-wave")
          : hazard.id === "river_flood" ? text("gcom-river-flood")
          : hazard.id === "pluvial_flood" ? text("gcom-surface-flood") : hazard.label,
      assessedToday: todayIds.has(hazard.id), assessedIn2050: futureIds.has(hazard.id),
      probability: todayIds.has(hazard.id) ? gcomLevel(current[0]) : text("not-assessed-today"),
      consequence: todayIds.has(hazard.id) ? gcomLevel(maximum) : text("not-assessed-today"), frequency: change(1),
      intensity: change(2),
      probabilityIn2050: futureIds.has(hazard.id) ? gcomLevel(future[0]) : text("not-assessed-in-2050"),
      when: futureIds.has(hazard.id)
        ? timescale === "dont_know"
          ? text("unknown")
          : (form.taxonomy.timescales.find((item) => item.id === timescale)?.label ?? (timescale || text("not-set")))
        : text("not-assessed-in-2050"),
      groups: groups
        .filter(
          (group) =>
            todayIds.has(hazard.id) &&
            ["high", "very_high"].includes(form.levels[`${impactBase("c11", hazard.id, group.id)}.impact`]?.value),
        )
        .map((group) => group.label),
    };
  });
}

export function reportExport(props: ReportProps) {
  const { version, progress, screen } = props;
  const publicView = screen === "report-public";
  const form = publicView ? publicReportForm(props.form) : props.form;
  const unknownAnswers = reportUnknownAnswers(form);
  const result = {
    assessment: form.crva.title, cityId: form.cityId, version: version.version, generatedAt: version.createdAt,
    publication: text("publication-status"), readyAt: version.readyAt,
    hazards: hazardReportingRows(form, props.form),
    vulnerableGroups: climateReceptors(form, false).map((group) => group.label),
    priorityRisks: reportRisks(form).map((risk) => ({
      rank: risk.rank, name: risk.name, hazard: risk.hazard, today: risk.today, in2050: risk.future,
    })),
    completeness: { ready: progress.ready, missing: progress.missing, unconfirmedCount: progress.unconfirmed.length },
    dataQuality: { unknownAnswerCount: unknownAnswers.length, ...(publicView ? {} : { unknownAnswers }) },
  };
  if (publicView) return redactPrivateSourceNames(props.form, result);
  const reviewer = screen === "report-reviewer";
  const levels = reviewer
    ? Object.fromEntries(Object.entries(form.levels).map(([key, level]) => [key, { value: level.value }]))
    : form.levels;
  const sources = reviewer ? [] : form.documents.filter(doc => canShare(form, doc)).map(({ file, details }) => ({
    title: details.title || file, publisher: details.publisher, year: details.year,
  }));
  return redactPrivateSourceNames(form, { ...result, levels, adaptiveFactors: form.adaptiveFactors, sources, gaps: reportGaps(props) });
}

export function exportCsv(form: AssessmentForm, rows: unknown[][]) {
  function escape(value: unknown) {
    const raw = String(value ?? "");
    const safe = /^\s*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return redactPrivateSourceNames(form, rows).map(row => row.map(escape).join(",")).join("\r\n");
}

export function reportCsv(props: ReportProps) {
  return exportCsv(props.form, [
    [text("csv-rank"), text("csv-priority-risk"), text("csv-hazard"), text("csv-today"), text("csv-2050")],
    ...reportRisks(props.screen === "report-public" ? publicReportForm(props.form) : props.form).map(
      (risk) => [risk.rank, risk.name, risk.hazard, risk.today, risk.future],
    ),
  ]);
}

/** Derive report figures from the same redacted snapshot as the written answers. */
export function reportSummary(source: AssessmentForm) {
  const form = {
    ...redactPrivateSourceNames(source, source),
    value: <T,>(key: string, fallback: T) => redactPrivateSourceNames(source, source.value(key, fallback)),
  };
  const hazards = reportHazards(form),
    groups = climateReceptors(form, false),
    sectors = climateReceptors(form, true),
    risks = reportRisks(form);
  const otherRisks = form.keyRisks.filter(risk => !form.priorityRiskIds.includes(risk.id));
  const highCount = (period: string) =>
    risks.filter(risk => ["high", "very_high"].includes(form.levels[`e1.${risk.id}.${period}`]?.value)).length;
  const ratings = (base: string) => ({
    value1: reportLevel(form, `${base}.likelihood`), value2: reportLevel(form, `${base}.frequency`),
    value3: reportLevel(form, `${base}.intensity`),
  });
  const todayIds = new Set(climateHazards(form).map((hazard) => hazard.id)),
    futureIds = new Set(climateHazards(form, true).map((hazard) => hazard.id));
  const futureChanges = hazards.filter(
    (hazard) => todayIds.has(hazard.id) && futureIds.has(hazard.id) && hazardIncreases(form, hazard.id),
  );
  return { form, hazards, groups, sectors, risks, otherRisks, highCount, ratings, todayIds, futureIds, futureChanges };
}
