import { climateHazards, climateReceptors, impactBase } from "./climate-model";
import type { ReportProps } from "./result-view";
import { stepNames, type Answer, type AssessmentForm } from "./workflow";

const ranks = ["very_low", "low", "medium", "high", "very_high"];

export function redactPrivateSourceNames<T>(form: AssessmentForm, value: T): T {
  const names = form.documents
    .filter(
      (document) =>
        !form.taxonomy.licences.find((licence) => licence.id === document.details.licence)?.shareable,
    )
    .flatMap((document) => [document.file, document.details.title])
    .filter((name): name is string => !!name?.trim())
    .sort((a, b) => b.length - a.length);
  const redact = (item: unknown): unknown => {
    if (typeof item === "string")
      return names.reduce((text, name) => text.replaceAll(name, "[Internal source]"), item);
    if (Array.isArray(item)) return item.map(redact);
    if (item && typeof item === "object")
      return Object.fromEntries(Object.entries(item).map(([key, child]) => [key, redact(child)]));
    return item;
  };
  return redact(value) as T;
}

export function reportHazards(form: AssessmentForm) {
  return [
    ...new Map(
      [...climateHazards(form), ...climateHazards(form, true)].map((hazard) => [hazard.id, hazard]),
    ).values(),
  ];
}

/** Public previews and every public download share this confirmed, narrow projection. */
export function publicReportForm(form: AssessmentForm): AssessmentForm {
  const answers: Record<string, Answer> = {};
  const allowed = [
    "b12.riverton_city.hazards",
    "b22.riverton_city.hazards",
    "a25.riverton_city.vulnerable_groups",
    "a25.riverton_city.custom_groups",
  ];
  for (const key of allowed) {
    const answer = form.answers[key];
    if (answer?.confirmed) answers[key] = { ...answer, sourceLink: null };
  }
  const groupKey = "a25.riverton_city.vulnerable_groups";
  const customGroups = answers["a25.riverton_city.custom_groups"]?.value;
  const allowedGroupIds = new Set(
    [...form.taxonomy.groupOptions, ...(Array.isArray(customGroups) ? customGroups : [])].map(
      (group) => group.id,
    ),
  );
  if (answers[groupKey] && Array.isArray(answers[groupKey].value))
    answers[groupKey] = {
      ...answers[groupKey],
      value: answers[groupKey].value.filter((id) => allowedGroupIds.has(id)),
    };
  const futureKey = "b22.riverton_city.hazards";
  if (form.answers[futureKey] && !form.answers[futureKey].confirmed)
    answers[futureKey] = { value: [], origin: "user", confirmed: true, edited: false };
  for (const [key, answer] of Object.entries(form.answers)) {
    if (/^b22\.medium\.[^.]+\.timescale$/.test(key) && answer.confirmed)
      answers[key] = { ...answer, sourceLink: null };
  }
  const risksConfirmed = form.answers["e1.riverton_city.key_risks"]?.confirmed === true;
  const keyRisks = risksConfirmed ? form.keyRisks.map((risk) => ({ ...risk, expertNote: null })) : [];
  const publicForm = {
    ...form,
    answers,
    keyRisks,
    priorityRiskIds: form.priorityRiskIds.filter((id) => keyRisks.some((risk) => risk.id === id)),
    documents: [],
    suggestions: [],
    adaptiveFactors: [],
    terms: { mappings: [], confirmed: false },
    value: <T>(key: string, fallback: T) => (answers[key]?.value ?? fallback) as T,
  };
  const hazardIds = new Set(reportHazards(publicForm).map((hazard) => hazard.id));
  const groupIds = new Set(climateReceptors(publicForm, false).map((group) => group.id));
  const riskIds = new Set(keyRisks.map((risk) => risk.id));
  publicForm.levels = Object.fromEntries(
    Object.entries(form.levels)
      .filter(([key]) => {
        const tokens = key.split(".");
        if (tokens[0] === "b12")
          return hazardIds.has(tokens[1]) && ["likelihood", "frequency", "intensity"].includes(tokens[2]);
        if (tokens[0] === "b22")
          return (
            tokens[1] === "medium" &&
            hazardIds.has(tokens[2]) &&
            ["likelihood", "frequency", "intensity"].includes(tokens[3])
          );
        if (tokens[0] === "c11")
          return hazardIds.has(tokens[1]) && groupIds.has(tokens[2]) && tokens[3] === "impact";
        if (tokens[0] === "e1") return riskIds.has(tokens[1]) && ["today", "in_2050"].includes(tokens[2]);
        return false;
      })
      .map(([key, level]) => [
        key,
        { value: [...ranks, "N/A", "dont_know"].includes(level.value) ? level.value : "" },
      ]),
  );
  return {
    ...redactPrivateSourceNames(form, publicForm),
    value: <T>(key: string, fallback: T) => redactPrivateSourceNames(form, publicForm.value(key, fallback)),
  };
}

export function reportLevel(form: AssessmentForm, key: string) {
  const value = form.levels[key]?.value;
  if (value === "dont_know") return "Don’t know";
  return value === "N/A"
    ? "Not applicable"
    : (form.taxonomy.levels.find((level) => level.id === value)?.label ??
        (value ? value.replaceAll("_", " ") : "Not set"));
}

export function gcomLevel(value?: string) {
  if (value === "dont_know") return "Unknown";
  return value === "very_low" || value === "low"
    ? "Low"
    : value === "medium"
      ? "Moderate"
      : value === "high" || value === "very_high"
        ? "High"
        : value === "N/A"
          ? "Not applicable"
          : "Not set";
}

export function reportRisks(form: AssessmentForm) {
  return [...new Set(form.priorityRiskIds)].flatMap((id, index) => {
    const risk = form.keyRisks.find((item) => item.id === id);
    if (!risk) return [];
    return [
      {
        ...risk,
        rank: index + 1,
        hazard: form.taxonomy.hazards.find((hazard) => hazard.id === risk.hazardId)?.label ?? risk.hazardId,
        today: reportLevel(form, `e1.${id}.today`),
        future: reportLevel(form, `e1.${id}.in_2050`),
        reason: form.value<string>(`e2.${id}.why_it_matters`, ""),
        whyToday: form.value<string>(`e1.${id}.why_today`, "") || form.levels[`e1.${id}.today`]?.reason || "",
        whyFuture:
          form.value<string>(`e1.${id}.why_2050`, "") || form.levels[`e1.${id}.in_2050`]?.reason || "",
      },
    ];
  });
}

export function reportAnswerName(form: AssessmentForm, key: string) {
  const tokens = key.split(".");
  const step = tokens[0];
  const stepName = Object.hasOwn(stepNames, step)
    ? stepNames[step as keyof typeof stepNames]
    : "Assessment answer";
  const subjects = [
    ...form.taxonomy.hazards,
    ...climateReceptors(form, false),
    ...form.taxonomy.keySectors.flatMap((sector) => sector.subSectors),
    ...form.adaptiveFactors.map((factor) => ({ id: factor.id, label: factor.name })),
    ...form.keyRisks.map((risk) => ({ id: risk.id, label: risk.name })),
  ];
  const subject = tokens
    .slice(1)
    .map((token) => subjects.find((item) => item.id === token)?.label)
    .filter(Boolean);
  const field = (tokens.at(-1) ?? "answer").replaceAll("_", " ");
  return [stepName, ...new Set(subject), field.charAt(0).toUpperCase() + field.slice(1)].join(" · ");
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
  const keys = Object.entries(form.levels)
    .filter(([key, level]) => level.value === "dont_know" && activeLevel(form, key))
    .map(([key]) => key);
  for (const [key, answer] of Object.entries(form.answers)) {
    const tokens = key.split(".");
    if (
      tokens[0] === "b22" &&
      tokens.at(-1) === "timescale" &&
      answer.value === "dont_know" &&
      climateHazards(form, true).some((h) => h.id === tokens[2])
    )
      keys.push(key);
  }
  return keys.map((key) => ({
    key,
    text: `${reportAnswerName(form, key)}: Don’t know`,
    step: key.split(".")[0],
  }));
}

export function reportGaps({ form, progress }: Pick<ReportProps, "form" | "progress">) {
  return [
    ...progress.missing.map((step) => ({
      key: step,
      text: `${stepNames[step]}: required inputs are missing`,
      step,
    })),
    ...progress.unconfirmed.map((key) => ({
      key,
      text: `${reportAnswerName(form, key)}: answer needs confirmation`,
      step: key.split(".")[0],
    })),
    ...Object.entries(form.levels)
      .filter(([key, level]) => !level.value && activeLevel(form, key))
      .map(([key]) => ({
        key,
        text: `${reportAnswerName(form, key)}: no level chosen`,
        step: key.split(".")[0],
      })),
  ];
}

export function hazardReportingRows(form: AssessmentForm) {
  const groups = climateReceptors(form, false),
    sectors = climateReceptors(form, true);
  const todayIds = new Set(climateHazards(form).map((hazard) => hazard.id));
  const futureIds = new Set(climateHazards(form, true).map((hazard) => hazard.id));
  return reportHazards(form).map((hazard) => {
    const timescale = form.value<string>(`b22.medium.${hazard.id}.timescale`, "");
    const dimensions = ["likelihood", "frequency", "intensity"];
    const current = dimensions.map((dimension) =>
      todayIds.has(hazard.id) ? form.levels[`b12.${hazard.id}.${dimension}`]?.value : undefined,
    );
    const future = dimensions.map((dimension) =>
      futureIds.has(hazard.id) ? form.levels[`b22.medium.${hazard.id}.${dimension}`]?.value : undefined,
    );
    const impacts = todayIds.has(hazard.id)
      ? [
          ...groups.map((group) => form.levels[`${impactBase("c11", hazard.id, group.id)}.impact`]?.value),
          ...sectors.map((sector) => form.levels[`${impactBase("c12", hazard.id, sector.id)}.impact`]?.value),
        ]
      : [];
    const maximum = impacts.includes("dont_know")
      ? "dont_know"
      : (impacts
          .filter((value) => value && ranks.includes(value))
          .sort((a, b) => ranks.indexOf(b!) - ranks.indexOf(a!))[0] ??
        (impacts.length && impacts.every((value) => value === "N/A") ? "N/A" : undefined));
    const change = (index: number) => {
      if (current[index] === "dont_know" || future[index] === "dont_know") return "Unknown";
      const before = ranks.indexOf(current[index] ?? ""),
        after = ranks.indexOf(future[index] ?? "");
      return before < 0 || after < 0
        ? "Not set"
        : after > before
          ? "Increase"
          : after < before
            ? "Decrease"
            : "No change";
    };
    return {
      id: hazard.id,
      yours: hazard.label,
      label:
        (
          {
            extreme_heat: "Heat wave",
            river_flood: "River flood",
            pluvial_flood: "Flash / surface flood",
          } as Record<string, string>
        )[hazard.id] ?? hazard.label,
      assessedToday: todayIds.has(hazard.id),
      assessedIn2050: futureIds.has(hazard.id),
      probability: todayIds.has(hazard.id) ? gcomLevel(current[0]) : "Not assessed today",
      consequence: todayIds.has(hazard.id) ? gcomLevel(maximum) : "Not assessed today",
      frequency: change(1),
      intensity: change(2),
      probabilityIn2050: futureIds.has(hazard.id) ? gcomLevel(future[0]) : "Not assessed in 2050",
      when: futureIds.has(hazard.id)
        ? timescale === "dont_know"
          ? "Unknown"
          : (form.taxonomy.timescales.find((item) => item.id === timescale)?.label ??
            (timescale || "Not set"))
        : "Not assessed in 2050",
      groups: groups
        .filter(
          (group) =>
            todayIds.has(hazard.id) &&
            ["high", "very_high"].includes(
              form.levels[`${impactBase("c11", hazard.id, group.id)}.impact`]?.value,
            ),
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
    assessment: form.crva.title,
    cityId: form.cityId,
    version: version.version,
    generatedAt: version.createdAt,
    publication: "Local preview; not published or submitted to GCoM",
    readyAt: version.readyAt,
    hazards: hazardReportingRows(form),
    vulnerableGroups: climateReceptors(form, false).map((group) => group.label),
    priorityRisks: reportRisks(form).map((risk) => ({
      rank: risk.rank,
      name: risk.name,
      hazard: risk.hazard,
      today: risk.today,
      in2050: risk.future,
    })),
    completeness: {
      ready: progress.ready,
      missing: progress.missing,
      unconfirmedCount: progress.unconfirmed.length,
    },
    dataQuality: {
      unknownAnswerCount: unknownAnswers.length,
      ...(publicView ? {} : { unknownAnswers }),
    },
  };
  return redactPrivateSourceNames(
    props.form,
    publicView
      ? result
      : {
          ...result,
          levels:
            screen === "report-reviewer"
              ? Object.fromEntries(
                  Object.entries(form.levels).map(([key, level]) => [key, { value: level.value }]),
                )
              : form.levels,
          adaptiveFactors: form.adaptiveFactors,
          sources:
            screen === "report-reviewer"
              ? []
              : form.documents
                  .filter(
                    (document) =>
                      form.taxonomy.licences.find((licence) => licence.id === document.details.licence)
                        ?.shareable,
                  )
                  .map((document) => ({
                    title: document.details.title || document.file,
                    publisher: document.details.publisher,
                    year: document.details.year,
                  })),
          gaps: reportGaps(props),
        },
  );
}

export function reportCsv(props: ReportProps) {
  const escape = (value: string | number) =>
    `"${String(value)
      .replace(/^([\s]*[=+@-])/, "'$1")
      .replaceAll('"', '""')}"`;
  return redactPrivateSourceNames(props.form, [
    ["Rank", "Priority risk", "Hazard", "Today", "2050"],
    ...reportRisks(props.screen === "report-public" ? publicReportForm(props.form) : props.form).map(
      (risk) => [risk.rank, risk.name, risk.hazard, risk.today, risk.future],
    ),
  ])
    .map((row) => row.map(escape).join(","))
    .join("\r\n");
}

export function downloadReportFile(content: BlobPart, filename: string, type: string) {
  const blob = new Blob([content], { type });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

/** Small uncompressed ZIP for the three actual browser-generated exports. */
export function reportZip(files: { name: string; text: string }[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder(),
    chunks: Uint8Array<ArrayBuffer>[] = [],
    central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  const header = (length: number) => new Uint8Array(length);
  const crc32 = (bytes: Uint8Array) => {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };
  for (const file of files) {
    const name = encoder.encode(file.name),
      body = encoder.encode(file.text),
      crc = crc32(body),
      local = header(30),
      directory = header(46);
    const lv = new DataView(local.buffer),
      dv = new DataView(directory.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, body.length, true);
    lv.setUint32(22, body.length, true);
    lv.setUint16(26, name.length, true);
    dv.setUint32(0, 0x02014b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 20, true);
    dv.setUint32(16, crc, true);
    dv.setUint32(20, body.length, true);
    dv.setUint32(24, body.length, true);
    dv.setUint16(28, name.length, true);
    dv.setUint32(42, offset, true);
    chunks.push(local, name, body);
    central.push(directory, name);
    offset += local.length + name.length + body.length;
  }
  const directorySize = central.reduce((sum, chunk) => sum + chunk.length, 0),
    end = header(22),
    ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, directorySize, true);
  ev.setUint32(16, offset, true);
  const result = header(offset + directorySize + end.length);
  let position = 0;
  for (const chunk of [...chunks, ...central, end]) {
    result.set(chunk, position);
    position += chunk.length;
  }
  return result;
}
