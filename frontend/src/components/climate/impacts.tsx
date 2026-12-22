"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Draft } from "@/components/clima/suggestions";
import { LevelField, ScaleGuide, SourceLink, StepHeading } from "@/components/assessment/fields";
import { cityArea, type AssessmentForm } from "@domain/workflow";
import { sourceOptions } from "@domain/sources";
import {
  climateHazards, climateReceptors, hazardIncreases, impactBase, impactSummary, levelIsSet, matrixIsSet,
  type AffectedArea,
} from "@domain/climate-model";
import { DistrictPicker } from "./districts";
import styles from "./climate.module.css";

import { Icon, Card, Text, TextCard, Strengthening } from "./fields";
import { useTranslation } from "react-i18next";

type Props = { form: AssessmentForm };

export function ScenarioSwitch({ form, selected, change }: Props & { selected: string; change: (scenario: string) => void }) {
  const { t } = useTranslation("climate");
  return (
    <div className={styles.scenarios} role="radiogroup" aria-label={t("scenario")}>
      <span className="muted">{t("scenario-2")}</span>
      {form.taxonomy.scenarios.filter((s) => s.id !== "low")
        .map((s) => (
          <button key={s.id} role="radio" aria-checked={selected === s.id} className={selected === s.id ? "primary" : "secondary"}
            onClick={() => change(s.id)}>
            {s.id === "medium" ? t("medium-required") : t("high-recommended")}
          </button>
        ))}
    </div>
  );
}

function impactSelection(key: string | undefined, step: string) {
  if (!key) return null;
  const future = key.match(/^(c21|c22)\.(medium|high)\.([^.]+)\.([^.]+)\.impact$/);
  if (future && future[1] === step) return { scenario: future[2], hazard: future[3], receptor: future[4] };
  const today = key.match(/^(c11|c12)\.([^.]+)\.([^.]+)\.impact$/);
  return today && today[1] === step ? { scenario: "medium", hazard: today[2], receptor: today[3] } : null;
}

export function Impacts({ form }: Props) {
  const { t } = useTranslation("climate");
  const step = form.step;
  const future = step.startsWith("c2");
  const sectors = step.endsWith("2");
  const linked = impactSelection(form.impactKey, step);
  const [selected, select] = useState(linked ? `${linked.hazard}:${linked.receptor}` : "");
  const [scenario, setScenario] = useState(linked?.scenario ?? "medium");
  const [editorFocusRequest, requestEditorFocus] = useState(0);
  const selectedCell = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const unavailable = useRef<HTMLParagraphElement>(null);
  const hazards = climateHazards(form, future);
  const receptors = climateReceptors(form, sectors);
  const linkedAvailable = !!linked && hazards.some((h) => h.id === linked.hazard) && receptors.some((r) => r.id === linked.receptor);
  const [selectedHazard, selectedReceptor] = selected.split(":");
  const hazard = hazards.find((h) => h.id === selectedHazard) ?? hazards[0];
  const receptor = receptors.find((r) => r.id === selectedReceptor) ?? receptors[0];
  const base = hazard && receptor ? impactBase(step, hazard.id, receptor.id, scenario) : "";
  useEffect(() => {
    if (!form.impactKey) return;
    const target = linkedAvailable ? selectedCell.current : unavailable.current;
    target?.scrollIntoView?.({ block: "center", inline: "center", behavior: "auto" });
    target?.focus({ preventScroll: true });
  }, [form.impactKey, linkedAvailable]);
  useEffect(() => {
    if (!editorFocusRequest) return;
    editor.current?.scrollIntoView?.({ block: "start", behavior: "auto" });
    editor.current?.focus({ preventScroll: true });
  }, [editorFocusRequest]);
  function chooseCell(hazardId: string, receptorId: string) {
    select(`${hazardId}:${receptorId}`);
    requestEditorFocus((count) => count + 1);
  }
  const kind = sectors ? t("sectors") : t("groups"), scenarioName = t(`scenario-${scenario}`);
  const title =
    step === "c11"
      ? t("c1-1-impacts-today-on-vulnerable-groups")
      : step === "c12"
        ? t("c1-2-impacts-today-on-key-sectors")
        : step === "c21" ? t("c2-1-impacts-in-2050-on-vulnerable-groups") : t("c2-2-impacts-in-2050-on-sectors");
  const question = future
    ? t(sectors ? "how-big-each-impact-on-the-citys-sectors" : "how-big-each-impact-could-be-by-2050")
    : t("each-cell-is-one-hazard-and-one", { value1: sectors ? t("sector") : t("group") });
  const instructions = form.clima
    ? t(future ? "you-set-the-levels-descriptions-are-optional" : "clima-drafts-the-description-you-set-how-big")
    : t("describe-the-impact-and-set-how-big-it");
  const lead = `${question} ${instructions}`;
  const summaryKey = `${step}.${future ? scenario : cityArea(form)}.summary`;
  const complete = matrixIsSet(form, step, scenario);
  const summary = form.value<string>(summaryKey, "");
  const count = hazards.length * receptors.length;
  return (
    <>
      <StepHeading title={title} lead={lead} />
      {form.impactKey && !linkedAvailable && (
        <p className="notice" role="status" tabIndex={-1} ref={unavailable}>{t("the-linked-impact-is-no-longer-available-in")}</p>
      )}
      {future && <ScenarioSwitch form={form} selected={scenario} change={setScenario} />}
      <Card title={
          future
            ? t("impact-level-in-2050-scenario", { scenario: scenarioName })
            : t("impact-level-for-each-hazard-and", { value1: sectors ? t("sector") : t("group") }) }
        action={ sectors && !future && form.clima ? <small className="muted">{t("you-set-every-level")}</small> : undefined }
      >
        {count ? (
          <>
            <p className={styles.matrixCue}>
              {t("swipe-or-scroll-horizontally-to-see-every")} {sectors ? t("sector") : t("group")}{t("select-a-cell-to-edit-its-level-below")}
            </p>
            <div className={styles.tableWrap} role="region" aria-label={t("impact-matrix-scroll-horizontally-for-more-columns")}
              tabIndex={0}>
              <table className={styles.matrix} style={{ "--impact-columns": receptors.length } as CSSProperties}>
                <thead>
                  <tr>
                    <th scope="col">{t("hazard")} {sectors ? t("sector-2") : t("group-2")}</th>
                    {receptors.map((r) => (<th scope="col" key={r.id} title={r.label}>{r.label}</th>))}
                  </tr>
                </thead>
                <tbody>
                  {hazards.map((h) => (
                    <tr key={h.id}>
                      <th scope="row"><span className={styles.matrixHazardName}>{h.label}</span></th>
                      {receptors.map((r) => {
                        const cellBase = impactBase(step, h.id, r.id, scenario);
                        // N/A counts only with its reason, as it does for the summary and for progress.
                        const level = levelIsSet(form, `${cellBase}.impact`) ? form.levels[`${cellBase}.impact`] : undefined;
                        const isSelected = hazard?.id === h.id && receptor?.id === r.id;
                        const desc = form.value<string>(`${cellBase}.description`, "");
                        return (
                          <td key={r.id}>
                            <button className={`${styles.cell} ${isSelected ? styles.selected : ""}`}
                              aria-label={`${h.label} × ${r.label}${future ? " · 2050" : ""}`} aria-pressed={isSelected}
                              ref={isSelected ? selectedCell : undefined} onClick={() => chooseCell(h.id, r.id)}>
                              {level && (
                                <span className={styles.cellLevel}>
                                  <span className={`${styles.levelTag} ${styles[`tone_${level.value}`] ?? ""}`}>
                                    {form.taxonomy.levels.find((l) => l.id === level.value)?.label ?? level.value}
                                  </span>
                                  {future && hazardIncreases(form, h.id, scenario) && (<small className="muted">{t("vs-today")}</small>)}
                                </span>
                              )}
                              <span className={styles.status}>
                                <Icon kind={level ? "check" : "chart"} />
                                {level
                                  ? t("scales-picked")
                                  : future ? t("pick-a-scale-to-determine-severity") : t("pick-scales-to-determine-overall-severity")}
                              </span>
                              <span className={styles.status}>
                                <Icon kind="file" />
                                {form.clima
                                  ? future ? level ? t("optional-note") : t("optional-draft-ready-to-review") : t("draft-ready-to-review")
                                  : desc ? t("description-added") : t("write-description")}
                              </span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className={styles.empty}>
            <p>{t("add-hazards-and")} {sectors ? t("key-sectors") : t("vulnerable-groups")} {t("before-assessing-impacts")}</p>
            <div className={styles.checks}>
              <button className="secondary" onClick={() => form.go("b12")}>{t("add-hazards")}</button>
              <button className="secondary" onClick={() => form.go(sectors ? "a24" : "a25")}>
                {t("add")} {kind}
              </button>
            </div>
          </div>
        )}
        {future && <small className="muted">{t("vs-today-your-hazard-level-is-higher-in")}</small>}
      </Card>
      {hazard && receptor && (
        <div ref={editor} className={styles.impactEditor} tabIndex={-1} role="region"
          aria-label={t("edit-impact", { label: hazard.label, value2: receptor.label, value3: future ? t("in-scenario", { scenario: scenarioName }) : "" })}
        >
          <Card title={`${hazard.label} × ${receptor.label}${future ? " · 2050" : ""}`}
            action={<><ScaleGuide form={form} /><Draft form={form} name={`${base}.description`} /></>}>
            <LevelField key={base} form={form} name={`${base}.impact`}
              label={t("how-big-is-the-impact", { value1: sectors ? t("for-receptor", { label: receptor.label }) : "" })}
              reasonKey={`${base}.description`} />
          </Card>
        </div>
      )}
      {sectors && !future && (
        <Card title={t("evidence-used")}>
          {form.documents.length ? (
            form.documents.map((document) => (<p key={document.documentId}>▤ {document.details.title ?? document.file}</p>))
          ) : (<p className="muted">{t("choose-an-approved-source-or-upload-evidence-of")}</p>)}
          <button className="secondary" onClick={() => form.go("sources")}>{t("upload-impact-records-reports-or-interview-notes")}</button>
        </Card>
      )}
      <Card title={t("most-affected", { kind, value2: future ? t("in-2050") : "" })} action={
          form.clima ? (<span className="tag">{complete ? t("ai-draft") : t("set-every-level-first-then-ai-draft")}</span>) : undefined
        }>
        {form.clima ? (
          <>
            {summary ? (<Text form={form} name={summaryKey} label={t("most-affected", { kind, value2: future ? t("in-2050") : "" })} />) : (
              <p className="muted">
                {t("clima-will-draft-this-once-you-have-set")} {count} {t("impact-levels")}
                {future ? t("for-the-scenario", { scenario: scenarioName }) : ""}{t("it-will-be-based-on-your-levels-not")}
              </p>
            )}
            <button className="secondary" disabled={!complete} onClick={() => form.set(summaryKey, impactSummary(form, step, scenario))}>
              {summary ? t("draft-again") : t("draft-summary")}
            </button>
          </>
        ) : (
          <>
            <p className="muted">{t("once-all-levels-are-set-summarise-who-or")}</p>
            <Text form={form} name={summaryKey} label={t("most-affected", { kind, value2: future ? t("in-2050") : "" })}
              placeholder={t("write-the-summary")} />
          </>
        )}
      </Card>
      <Strengthening form={form} step={step} sector={receptor?.id} />
    </>
  );
}

export function AffectedAreas({ form }: Props) {
  const { t } = useTranslation("climate");
  const future = form.step === "c23";
  const step = future ? "c23" : "c13";
  const [scenario, setScenario] = useState("medium");
  const scenarioName = t(`scenario-${scenario}`);
  const name = `${step}.${future ? scenario : cityArea(form)}.affected_areas`;
  const areas = form.value<AffectedArea[]>(name, [{ name: "", hazards: [], reason: "" }]);
  const hazards = climateHazards(form, future);
  const edit = (index: number, patch: Partial<AffectedArea>) =>
    form.set(name, areas.map((area, i) => (i === index ? { ...area, ...patch } : area)));
  return (
    <>
      <StepHeading title={future ? t("c2-3-most-affected-areas-in-2050") : t("c1-3-most-affected-areas-today")}
        lead={ future ? t("where-impacts-are-likely-to-be-felt-most") : t("where-in-the-city-climate-impacts-are-felt") }
        optional />
      {future && (<Card title={t("scenario")} note=""><ScenarioSwitch form={form} selected={scenario} change={setScenario} /></Card>)}
      <Card title={future ? t("district-boundaries-2050-scenario", { scenario: scenarioName }) : t("district-boundaries")} optional >
        <DistrictPicker form={form} areas={areas} hazards={hazards} onChange={(next) => form.set(name, next)} />
      </Card>
      <Card title={future ? t("selected-areas-scenario", { scenario: scenarioName }) : t("selected-areas")} optional
        action={<Draft form={form} name={name} />}>
        <div className={styles.areaList}>
          {areas.map((area, index) => (
            <div className={styles.area} key={index}>
              <label>
                {t("area")}
                <input aria-label={t("area-2", { value1: index + 1 })} placeholder={t("e-g-district")} value={area.name}
                  onChange={(event) => edit(index, { name: event.target.value })} />
              </label>
              <fieldset>
                <legend>{t("hazards-that-affect-it")}</legend>
                <div className={styles.checks}>
                  {hazards.map((h) => (
                    <label key={h.id}>
                      <input type="checkbox" checked={area.hazards.includes(h.id)} onChange={(event) =>
                          edit(index, {
                            hazards: event.target.checked ? [...area.hazards, h.id] : area.hazards.filter((id) => id !== h.id),
                          }) } />
                      {h.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label>
                {t("why-it-is-affected")}
                <input aria-label={t("why-area-is-affected", { value1: index + 1 })} value={area.reason}
                  placeholder={t("e-g-low-lying-streets-near-the-channel")}
                  onChange={(event) => edit(index, { reason: event.target.value })} />
              </label>
              <label>
                {t("source")}
                <select aria-label={t("source-for-area", { value1: index + 1 })} value={area.source ?? ""}
                  onChange={(event) => edit(index, { source: event.target.value })}>
                  <option value="">{t("choose")}</option>
                  {sourceOptions(form).map(({ id, label }) => (<option key={id} value={id}>{label}</option>))}
                </select>
              </label>
              <button className={`link ${styles.areaRemove}`} onClick={() => form.set(name, areas.filter((_, i) => i !== index)) }
                aria-label={t("remove-area", { value1: area.name || index + 1 })}>
                {t("remove-area-2")}
              </button>
            </div>
          ))}
        </div>
        <button className="secondary" onClick={() => form.set(name, [...areas, { name: "", hazards: [], reason: "" }])}>
          {t("add-area")}
        </button>
        <SourceLink form={form} name={name} hint={t("risk-maps-in-the-climate-action-plan-or")} />
      </Card>
      {future && (
        <TextCard form={form} title={t("high-scenario")} name="c23.high.affected_areas_note" optional
          hint={t("the-national-adaptation-plan-or-local-risk-studies")}
          placeholder={t("which-areas-change-in-the-high-scenario")} />
      )}
    </>
  );
}
