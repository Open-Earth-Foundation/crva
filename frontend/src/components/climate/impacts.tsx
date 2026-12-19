"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Draft } from "@/components/clima/suggestions";
import { LevelField, ScaleGuide, StepHeading } from "@/components/assessment/fields";
import type { AssessmentForm } from "@domain/workflow";
import {
  AREA,
  climateHazards,
  climateReceptors,
  hazardIncreases,
  impactBase,
  impactSummary,
  matrixIsSet,
  type AffectedArea,
} from "@domain/climate-model";
import { DistrictPicker } from "./districts";
import styles from "./climate.module.css";

import { Icon, Card, Text, Sources, TextCard, Strengthening } from "./fields";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "climate");
type Props = { form: AssessmentForm };

export function ScenarioSwitch({
  form,
  selected,
  change,
}: Props & { selected: string; change: (scenario: string) => void }) {
  return (
    <div className={styles.scenarios} role="radiogroup" aria-label={translate("scenario")}>
      <span className="muted">{translate("scenario-2")}</span>
      {form.taxonomy.scenarios
        .filter((s) => s.id !== "low")
        .map((s) => (
          <button
            key={s.id}
            role="radio"
            aria-checked={selected === s.id}
            className={selected === s.id ? "primary" : "secondary"}
            onClick={() => change(s.id)}
          >
            {s.id === "medium" ? translate("medium-required") : translate("high-recommended")}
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
  const linkedAvailable =
    !!linked &&
    hazards.some((h) => h.id === linked.hazard) &&
    receptors.some((r) => r.id === linked.receptor);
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
  const kind = sectors ? "sectors" : "groups";
  const title =
    step === "c11"
      ? translate("c1-1-impacts-today-on-vulnerable-groups")
      : step === "c12"
        ? translate("c1-2-impacts-today-on-key-sectors")
        : step === "c21"
          ? translate("c2-1-impacts-in-2050-on-vulnerable-groups")
          : translate("c2-2-impacts-in-2050-on-sectors");
  const lead = `${future ? (sectors ? translate("how-big-each-impact-on-the-citys-sectors") : translate("how-big-each-impact-could-be-by-2050")) : translate("each-cell-is-one-hazard-and-one", { value1: sectors ? translate("sector") : translate("group") })} ${form.clima ? (future ? translate("you-set-the-levels-descriptions-are-optional") : translate("clima-drafts-the-description-you-set-how-big")) : translate("describe-the-impact-and-set-how-big-it")}`;
  const summaryKey = `${step}.${future ? scenario : AREA}.summary`;
  const complete = matrixIsSet(form, step, scenario);
  const summary = form.value<string>(summaryKey, "");
  const count = hazards.length * receptors.length;
  return (
    <>
      <StepHeading title={title} lead={lead} />
      {form.impactKey && !linkedAvailable && (
        <p className="notice" role="status" tabIndex={-1} ref={unavailable}>
          {translate("the-linked-impact-is-no-longer-available-in")}
        </p>
      )}
      {future && <ScenarioSwitch form={form} selected={scenario} change={setScenario} />}
      <Card
        title={
          future
            ? translate("impact-level-in-2050-scenario", { scenario })
            : translate("impact-level-for-each-hazard-and", { value1: sectors ? translate("sector") : translate("group") })
        }
        action={
          sectors && !future && form.clima ? <small className="muted">{translate("you-set-every-level")}</small> : undefined
        }
      >
        {count ? (
          <>
            <p className={styles.matrixCue}>
              {translate("swipe-or-scroll-horizontally-to-see-every")} {sectors ? "sector" : "group"}{translate("select-a-cell-to-edit-its-level-below")}
            </p>
            <div
              className={styles.tableWrap}
              role="region"
              aria-label={translate("impact-matrix-scroll-horizontally-for-more-columns")}
              tabIndex={0}
            >
              <table
                className={styles.matrix}
                style={{ "--impact-columns": receptors.length } as CSSProperties}
              >
                <thead>
                  <tr>
                    <th scope="col">{translate("hazard")} {sectors ? translate("sector-2") : translate("group-2")}</th>
                    {receptors.map((r) => (
                      <th scope="col" key={r.id} title={r.label}>
                        {r.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {hazards.map((h) => (
                    <tr key={h.id}>
                      <th scope="row">
                        <span className={styles.matrixHazardName}>{h.label}</span>
                      </th>
                      {receptors.map((r) => {
                        const cellBase = impactBase(step, h.id, r.id, scenario);
                        const level = form.levels[`${cellBase}.impact`];
                        const isSelected = hazard?.id === h.id && receptor?.id === r.id;
                        const desc = form.value<string>(`${cellBase}.description`, "");
                        return (
                          <td key={r.id}>
                            <button
                              className={`${styles.cell} ${isSelected ? styles.selected : ""}`}
                              aria-label={`${h.label} × ${r.label}${future ? " · 2050" : ""}`}
                              aria-pressed={isSelected}
                              ref={isSelected ? selectedCell : undefined}
                              onClick={() => chooseCell(h.id, r.id)}
                            >
                              {level && (
                                <span className={styles.cellLevel}>
                                  <span
                                    className={`${styles.levelTag} ${styles[`tone_${level.value}`] ?? ""}`}
                                  >
                                    {form.taxonomy.levels.find((l) => l.id === level.value)?.label ??
                                      level.value}
                                  </span>
                                  {future && hazardIncreases(form, h.id, scenario) && (
                                    <small className="muted">{translate("vs-today")}</small>
                                  )}
                                </span>
                              )}
                              <span className={styles.status}>
                                <Icon kind={level ? "check" : "chart"} />
                                {level
                                  ? translate("scales-picked")
                                  : future
                                    ? translate("pick-a-scale-to-determine-severity")
                                    : translate("pick-scales-to-determine-overall-severity")}
                              </span>
                              <span className={styles.status}>
                                <Icon kind="file" />
                                {form.clima
                                  ? future
                                    ? level
                                      ? translate("optional-note")
                                      : translate("optional-draft-ready-to-review")
                                    : translate("draft-ready-to-review")
                                  : desc
                                    ? translate("description-added")
                                    : translate("write-description")}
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
            <p>{translate("add-hazards-and")} {sectors ? translate("key-sectors") : translate("vulnerable-groups")} {translate("before-assessing-impacts")}</p>
            <div className={styles.checks}>
              <button className="secondary" onClick={() => form.go("b12")}>
                {translate("add-hazards")}
              </button>
              <button className="secondary" onClick={() => form.go(sectors ? "a24" : "a25")}>
                {translate("add")} {sectors ? "sectors" : "groups"}
              </button>
            </div>
          </div>
        )}
        {future && <small className="muted">{translate("vs-today-your-hazard-level-is-higher-in")}</small>}
      </Card>
      {hazard && receptor && (
        <div
          ref={editor}
          className={styles.impactEditor}
          tabIndex={-1}
          role="region"
          aria-label={translate("edit-impact", { label: hazard.label, value2: receptor.label, value3: future ? ` · 2050 · ${scenario} scenario` : "" })}
        >
          <Card
            title={`${hazard.label} × ${receptor.label}${future ? " · 2050" : ""}`}
            action={
              <>
                <ScaleGuide form={form} />
                <Draft form={form} name={`${base}.description`} />
              </>
            }
          >
            <LevelField
              key={base}
              form={form}
              name={`${base}.impact`}
              label={translate("how-big-is-the-impact", { value1: sectors ? ` for ${receptor.label}` : "" })}
              reasonKey={`${base}.description`}
            />
          </Card>
        </div>
      )}
      {sectors && !future && (
        <Card title={translate("evidence-used")}>
          {form.documents.length ? (
            form.documents.map((document) => (
              <p key={document.documentId}>▤ {document.details.title ?? document.file}</p>
            ))
          ) : form.clima ? (
            <p>{translate("climate-action-plan-2020-sample-source")}</p>
          ) : (
            <p className="muted">{translate("choose-an-approved-source-or-upload-evidence-of")}</p>
          )}
          <button className="secondary" onClick={() => form.go("sources")}>
            {translate("upload-impact-records-reports-or-interview-notes")}
          </button>
        </Card>
      )}
      <Card
        title={translate("most-affected", { kind, value2: future ? translate("in-2050") : "" })}
        action={
          form.clima ? (
            <span className="tag">{complete ? translate("ai-draft") : translate("set-every-level-first-then-ai-draft")}</span>
          ) : undefined
        }
      >
        {form.clima ? (
          <>
            {summary ? (
              <Text
                form={form}
                name={summaryKey}
                label={translate("most-affected", { kind, value2: future ? translate("in-2050") : "" })}
              />
            ) : (
              <p className="muted">
                {translate("clima-will-draft-this-once-you-have-set")} {count} {translate("impact-levels")}
                {future ? translate("for-the-scenario", { scenario }) : ""}{translate("it-will-be-based-on-your-levels-not")}
              </p>
            )}
            <button
              className="secondary"
              disabled={!complete}
              onClick={() => form.set(summaryKey, impactSummary(form, step, scenario))}
            >
              {summary ? translate("draft-again") : translate("draft-summary")}
            </button>
          </>
        ) : (
          <>
            <p className="muted">{translate("once-all-levels-are-set-summarise-who-or")}</p>
            <Text
              form={form}
              name={summaryKey}
              label={translate("most-affected", { kind, value2: future ? translate("in-2050") : "" })}
              placeholder={translate("write-the-summary")}
            />
          </>
        )}
      </Card>
      <Strengthening form={form} step={step} sector={receptor?.id} />
    </>
  );
}

export function AffectedAreas({ form }: Props) {
  const future = form.step === "c23";
  const step = future ? "c23" : "c13";
  const [scenario, setScenario] = useState("medium");
  const name = `${step}.${future ? scenario : AREA}.affected_areas`;
  const areas = form.value<AffectedArea[]>(name, [{ name: "", hazards: [], reason: "" }]);
  const hazards = climateHazards(form, future);
  const edit = (index: number, patch: Partial<AffectedArea>) =>
    form.set(
      name,
      areas.map((area, i) => (i === index ? { ...area, ...patch } : area)),
    );
  return (
    <>
      <StepHeading
        title={future ? translate("c2-3-most-affected-areas-in-2050") : translate("c1-3-most-affected-areas-today")}
        lead={
          future
            ? translate("where-impacts-are-likely-to-be-felt-most")
            : translate("where-in-the-city-climate-impacts-are-felt")
        }
        optional
      />
      {future && (
        <Card title={translate("scenario")} note="">
          <ScenarioSwitch form={form} selected={scenario} change={setScenario} />
        </Card>
      )}
      <Card
        title={future ? translate("district-boundaries-2050-scenario", { scenario }) : translate("district-boundaries")}
        optional
      >
        <DistrictPicker
          form={form}
          areas={areas}
          hazards={hazards}
          onChange={(next) => form.set(name, next)}
        />
      </Card>
      <Card
        title={future ? translate("selected-areas-scenario", { scenario }) : translate("selected-areas")}
        optional
        action={<Draft form={form} name={name} />}
      >
        <div className={styles.areaList}>
          {areas.map((area, index) => (
            <div className={styles.area} key={index}>
              <label>
                {translate("area")}
                <input
                  aria-label={translate("area-2", { value1: index + 1 })}
                  placeholder={translate("e-g-lowmoor")}
                  value={area.name}
                  onChange={(event) => edit(index, { name: event.target.value })}
                />
              </label>
              <fieldset>
                <legend>{translate("hazards-that-affect-it")}</legend>
                <div className={styles.checks}>
                  {hazards.map((h) => (
                    <label key={h.id}>
                      <input
                        type="checkbox"
                        checked={area.hazards.includes(h.id)}
                        onChange={(event) =>
                          edit(index, {
                            hazards: event.target.checked
                              ? [...area.hazards, h.id]
                              : area.hazards.filter((id) => id !== h.id),
                          })
                        }
                      />
                      {h.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label>
                {translate("why-it-is-affected")}
                <input
                  aria-label={translate("why-area-is-affected", { value1: index + 1 })}
                  value={area.reason}
                  placeholder={translate("e-g-low-lying-streets-near-the-channel")}
                  onChange={(event) => edit(index, { reason: event.target.value })}
                />
              </label>
              <label>
                {translate("source")}
                <select
                  aria-label={translate("source-for-area", { value1: index + 1 })}
                  value={area.source ?? ""}
                  onChange={(event) => edit(index, { source: event.target.value })}
                >
                  <option value="">{translate("choose")}</option>
                  {form.documents
                    .filter((d) => d.checks.every((c) => c.ok))
                    .map((d) => (
                      <option key={d.documentId} value={d.documentId}>
                        {d.details.title ?? d.file}
                      </option>
                    ))}
                </select>
              </label>
              <button
                className={`link ${styles.areaRemove}`}
                onClick={() =>
                  form.set(
                    name,
                    areas.filter((_, i) => i !== index),
                  )
                }
                aria-label={translate("remove-area", { value1: area.name || index + 1 })}
              >
                {translate("remove-area-2")}
              </button>
            </div>
          ))}
        </div>
        <button
          className="secondary"
          onClick={() => form.set(name, [...areas, { name: "", hazards: [], reason: "" }])}
        >
          {translate("add-area")}
        </button>
        <Sources form={form} name={name} hint={translate("risk-maps-in-the-climate-action-plan-or")} />
      </Card>
      {future && (
        <TextCard
          form={form}
          title={translate("high-scenario")}
          name="c23.high.affected_areas_note"
          optional
          hint={translate("the-national-adaptation-plan-or-local-risk-studies")}
          placeholder={translate("which-areas-change-in-the-high-scenario")}
        />
      )}
    </>
  );
}
