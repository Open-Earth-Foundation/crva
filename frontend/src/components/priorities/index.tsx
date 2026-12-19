"use client";

import { useState } from "react";
import { Draft } from "@/components/clima/suggestions";
import { LevelField, ScaleGuide, SourceLink, StepHeading } from "@/components/assessment/fields";
import { Dialog } from "@/components/dialog";
import { climateAllHazards, climateHazards, climateReceptors } from "@domain/climate-model";
import {
  basisLabel,
  levelLabel,
  movePriority,
  priorityList,
  riskNames,
  riskIssues,
  riskDependenciesChanged,
  uniqueRecordId,
  type CustomGroupMapping,
  type PreviousRiskAssessment,
} from "@domain/priorities-model";
import type { AssessmentForm, Risk, Step } from "@domain/workflow";
import styles from "./priorities.module.css";
import { Adaptation } from "./adaptation";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "priorities");

type Props = { form: AssessmentForm };

function EditorText({
  form,
  name,
  label,
  placeholder,
  rows = 2,
}: Props & { name: string; label: string; placeholder?: string; rows?: number }) {
  return (
    <textarea
      className={styles.text}
      aria-label={label}
      value={form.value<string>(name, "")}
      rows={rows}
      placeholder={placeholder}
      onChange={(event) => form.set(name, event.target.value)}
    />
  );
}

function LevelTag({ form, name }: Props & { name: string }) {
  return (
    <span
      aria-label={`${name.endsWith("today") ? translate("risk-level-today") : translate("risk-level-in-2050")}: ${levelLabel(form, name)}`}
      className={`${styles.levelTag} ${styles[`level_${form.levels[name]?.value}`] ?? ""}`}
    >
      {levelLabel(form, name)}
    </span>
  );
}

function RiskEditor({ form, initial, close }: Props & { initial?: Risk; close: () => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [hazard, setHazard] = useState(initial?.hazardId ?? "");
  const [groups, setGroups] = useState(initial?.groupIds ?? []);
  const [sectors, setSectors] = useState(initial?.sectorIds ?? []);
  const [cascading, setCascading] = useState(initial?.cascading ?? false);
  const [links, setLinks] = useState(initial?.linkedRiskIds ?? []);
  const [description, setDescription] = useState(
    initial ? form.value(`e1.${initial.id}.description`, "") : "",
  );
  const selectedGroups = climateReceptors(form, false);
  const groupOptions = selectedGroups.filter((g) => form.taxonomy.groupOptions.some((t) => t.id === g.id));
  const customOptions = selectedGroups.filter((g) => !form.taxonomy.groupOptions.some((t) => t.id === g.id));
  const [customChoices, setCustomChoices] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (initial ? form.value<CustomGroupMapping[]>(`e1.${initial.id}.custom_group_mappings`, []) : []).map(
        (m) => [m.customGroupId, m.commonGroupId],
      ),
    ),
  );
  const customMappings = customOptions.flatMap((g) =>
    form.taxonomy.groupOptions.some((t) => t.id === customChoices[g.id])
      ? [{ customGroupId: g.id, customGroupName: g.label, commonGroupId: customChoices[g.id] }]
      : [],
  );
  const sectorOptions = climateReceptors(form, true);
  const hazardOptions = climateAllHazards(form);
  const allowedGroups = new Set(groupOptions.map((g) => g.id));
  const allowedSectors = new Set(sectorOptions.map((s) => s.id));
  const validGroups = [
    ...new Set([
      ...groups.filter((id) => allowedGroups.has(id)),
      ...customMappings.map((m) => m.commonGroupId),
    ]),
  ];
  const validSectors = sectors.filter((id) => allowedSectors.has(id));
  const materialChange =
    initial &&
    riskDependenciesChanged(initial, {
      ...initial,
      hazardId: hazard,
      groupIds: validGroups,
      sectorIds: validSectors,
      basisCells: customMappings.map((mapping) => `c11.${hazard}.${mapping.customGroupId}.impact`),
    });
  const valid = Boolean(
    name.trim() &&
    hazardOptions.some((h) => h.id === hazard) &&
    (validGroups.length || validSectors.length) &&
    description.trim(),
  );
  const change = (ids: string[], id: string, on: boolean) =>
    on ? [...ids, id] : ids.filter((value) => value !== id);
  return (
    <Dialog title={initial ? translate("edit-risk") : translate("add-a-risk")} onClose={close}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          const id =
            initial?.id ??
            uniqueRecordId(
              name,
              form.keyRisks.map((r) => r.id),
            );
          const impactGroups = [
            ...groups.filter((id) => allowedGroups.has(id)),
            ...customMappings.map((m) => m.customGroupId),
          ];
          const today = climateHazards(form).some((item) => item.id === hazard),
            future = climateHazards(form, true).some((item) => item.id === hazard);
          const basisCells = [
            ...impactGroups.flatMap((group) => [
              ...(today ? [`c11.${hazard}.${group}.impact`] : []),
              ...(future ? [`c21.medium.${hazard}.${group}.impact`] : []),
            ]),
            ...validSectors.flatMap((sector) => [
              ...(today ? [`c12.${hazard}.${sector}.impact`] : []),
              ...(future ? [`c22.medium.${hazard}.${sector}.impact`] : []),
            ]),
          ];
          const risk: Risk = {
            id,
            name: name.trim(),
            hazardId: hazard,
            groupIds: validGroups,
            sectorIds: validSectors,
            basisCells,
            cascading,
            linkedRiskIds: cascading
              ? links.filter((link) => form.keyRisks.some((r) => r.id === link && r.id !== id))
              : [],
            expertNote: initial?.expertNote ?? null,
          };
          form.setRisks(
            initial ? form.keyRisks.map((r) => (r.id === initial.id ? risk : r)) : [...form.keyRisks, risk],
          );
          form.set(`e1.${id}.description`, description.trim());
          form.set(`e1.${id}.custom_group_mappings`, customMappings);
          close();
        }}
      >
        <label className={styles.label}>
          {translate("risk-name")}
          <input
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={translate("e-g-water-shortages-in-summer-droughts")}
          />
        </label>
        <label className={styles.label}>
          {translate("hazard")}
          <select required value={hazard} onChange={(e) => setHazard(e.target.value)}>
            <option value="">{translate("choose-a-hazard")}</option>
            {hazardOptions.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label}
              </option>
            ))}
          </select>
        </label>
        <fieldset className={styles.fieldset}>
          <legend>{translate("groups-or-sectors-affected")}</legend>
          <div className={styles.checks}>
            {groupOptions.map((g) => (
              <label key={g.id}>
                <input
                  type="checkbox"
                  checked={groups.includes(g.id)}
                  onChange={(e) => setGroups(change(groups, g.id, e.target.checked))}
                />
                {g.label}
              </label>
            ))}
            {sectorOptions.map((s) => (
              <label key={s.id}>
                <input
                  type="checkbox"
                  checked={sectors.includes(s.id)}
                  onChange={(e) => setSectors(change(sectors, s.id, e.target.checked))}
                />
                {s.label}
              </label>
            ))}
          </div>
          {customOptions.length > 0 && (
            <div className={styles.mapping}>
              <p className="notice">
                {translate("your-local-group-name-is-kept-in-this")}
              </p>
              {customOptions.map((g) => (
                <label className={styles.label} key={g.id}>
                  {g.label} {translate("closest-common-group")}
                  <select
                    aria-label={translate("common-group-for", { label: g.label })}
                    value={customChoices[g.id] ?? ""}
                    onChange={(event) =>
                      setCustomChoices((prev) => ({ ...prev, [g.id]: event.target.value }))
                    }
                  >
                    <option value="">{translate("not-affected-choose-a-group")}</option>
                    {form.taxonomy.groupOptions.map((common) => (
                      <option key={common.id} value={common.id}>
                        {common.label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}
          {!groupOptions.length && !customOptions.length && !sectorOptions.length && (
            <p className="notice">{translate("add-vulnerable-groups-or-key-sectors-in-part")}</p>
          )}
        </fieldset>
        <label className={styles.label}>
          {translate("risk-description")}
          <textarea
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder={translate("describe-the-risk-what-happens-to-whom-and")}
          />
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={cascading} onChange={(e) => setCascading(e.target.checked)} />
          {translate("this-risk-can-trigger-other-risks")}
        </label>
        {cascading && (
          <fieldset className={styles.fieldset}>
            <legend>
              {translate("linked-risks")} <span className="muted">{translate("optional")}</span>
            </legend>
            <div className={styles.checks}>
              {form.keyRisks
                .filter((r) => r.id !== initial?.id)
                .map((r) => (
                  <label key={r.id}>
                    <input
                      type="checkbox"
                      checked={links.includes(r.id)}
                      onChange={(e) => setLinks(change(links, r.id, e.target.checked))}
                    />
                    {r.name}
                  </label>
                ))}
            </div>
          </fieldset>
        )}
        {materialChange && (
          <p className="notice" role="alert">
            {translate("changing-the-hazard-or-affected-groups-or-sectors")}
          </p>
        )}
        <div className="actions">
          <button type="button" className="secondary" onClick={close}>
            {translate("cancel")}
          </button>
          <button type="submit" className="primary" disabled={!valid}>
            {materialChange ? translate("save-and-reassess") : initial ? translate("save-risk") : translate("add-risk")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function currentRiskForm(form: AssessmentForm, id: string): AssessmentForm {
  return form.value<unknown[]>(`e1.${id}.assessment_history`, []).length
    ? {
        ...form,
        suggestions: form.suggestions.filter(
          (item) => !item.key.startsWith(`e1.${id}.`) && item.key !== `e2.${id}.why_it_matters`,
        ),
      }
    : form;
}

function KeyRisks({ form }: Props) {
  const [editing, edit] = useState<Risk | "new" | null>(null);
  const [notes, showNotes] = useState<string[]>([]);
  const remove = (id: string) => {
    form.setRisks(
      form.keyRisks
        .filter((r) => r.id !== id)
        .map((r) => ({ ...r, linkedRiskIds: r.linkedRiskIds.filter((link) => link !== id) })),
    );
    if (form.priorityRiskIds.includes(id))
      form.setPriorities(form.priorityRiskIds.filter((item) => item !== id));
  };
  return (
    <>
      <StepHeading
        title={translate("e1-key-risks")}
        lead={translate("the-main-climate-risks-to-your-vulnerable-groups")}
      />
      <ScaleGuide form={form} />
      {form.keyRisks.map((risk) => {
        const names = riskNames(form, risk);
        const riskForm = currentRiskForm(form, risk.id);
        const issues = riskIssues(form, risk);
        const rated =
          form.levels[`e1.${risk.id}.today`]?.value && form.levels[`e1.${risk.id}.in_2050`]?.value;
        const hasNotes = notes.includes(risk.id) || Boolean(risk.expertNote);
        const history = form.value<PreviousRiskAssessment[]>(`e1.${risk.id}.assessment_history`, []);
        return (
          <article className={`field-card ${styles.risk}`} key={risk.id}>
            <div className="field-title">
              <strong>{risk.name}</strong>
              {form.clima && (
                <span className="tag" data-tone={rated ? "good" : undefined}>
                  {rated
                    ? translate("confirmed")
                    : history.length
                      ? translate("reassessment-required-set-both-levels")
                      : translate("ai-draft-set-both-levels-to-confirm")}
                </span>
              )}
            </div>
            <div className={styles.tags}>
              <span className="tag">{names.hazard}</span>
              {names.receptors.map((name, i) => (
                <span className="tag" key={`${name}-${i}`}>
                  {name}
                </span>
              ))}
            </div>
            {history.length > 0 && (
              <>
                {!rated && (
                  <p className="notice" role="status">
                    {translate("this-risks-hazard-or-affected-groups-or-sectors")}
                  </p>
                )}
                <details className={styles.previousAssessment}>
                  <summary>{translate("previous-assessments-for-reference-only")}</summary>
                  <div className="stack">
                    {history.map((entry, index) => {
                      const prefix = `e1.${risk.id}`;
                      return (
                        <section className="field-card" key={index}>
                          <strong>
                            {translate("before-change")} {index + 1}: {entry.risk.name}
                          </strong>
                          <p className="muted">
                            {translate("hazard-2")}{" "}
                            {form.taxonomy.hazards.find((hazard) => hazard.id === entry.risk.hazardId)
                              ?.label ?? entry.risk.hazardId}
                          </p>
                          {entry.answers[`${prefix}.description`]?.value ? (
                            <p>{String(entry.answers[`${prefix}.description`].value)}</p>
                          ) : null}
                          {(
                            [
                              ["today", translate("today"), "why_today"],
                              ["in2050", translate("in-2050"), "why_2050"],
                            ] as const
                          ).map(([period, label, field]) => (
                            <p key={period}>
                              <b>
                                {label}:{" "}
                                {(form.taxonomy.levels.find(
                                  (level) => level.id === entry.levels[period]?.value,
                                )?.label ??
                                  entry.levels[period]?.value) ||
                                  translate("not-set")}
                              </b>
                              <br />
                              {String(
                                entry.answers[`${prefix}.${field}`]?.value ??
                                  entry.levels[period]?.reason ??
                                  "",
                              )}
                            </p>
                          ))}
                          {entry.answers[`e2.${risk.id}.why_it_matters`]?.value ? (
                            <p>
                              <b>{translate("previous-priority-reason")}</b>{" "}
                              {String(entry.answers[`e2.${risk.id}.why_it_matters`].value)}
                            </p>
                          ) : null}
                          {entry.risk.expertNote && (
                            <p>
                              <b>{translate("previous-expert-notes")}</b> {entry.risk.expertNote}
                            </p>
                          )}
                        </section>
                      );
                    })}
                  </div>
                </details>
              </>
            )}
            {issues.length > 0 && (
              <div className="notice">
                <strong>{translate("review-this-risks-links")}</strong>
                {issues.map((issue) => (
                  <p key={issue}>{issue}</p>
                ))}
                <p>
                  {translate("edit-this-risk-to-choose-current-hazards-and")}
                </p>
                <div className={styles.recordActions}>
                  <button className="link" onClick={() => edit(risk)}>
                    {translate("update-risk-links")}
                  </button>
                  <button className="link" onClick={() => form.go("b12")}>
                    {translate("review-hazards")}
                  </button>
                  <button className="link" onClick={() => form.go("a25")}>
                    {translate("review-groups")}
                  </button>
                  <button className="link" onClick={() => form.go("a24")}>
                    {translate("review-sectors")}
                  </button>
                </div>
              </div>
            )}
            <EditorText
              form={riskForm}
              name={`e1.${risk.id}.description`}
              label={risk.name}
              placeholder={translate("describe-the-risk-what-happens-to-whom-and")}
            />
            <SourceLink form={riskForm} name={`e1.${risk.id}.description`} />
            <div className={styles.basis}>
              <span>{translate("based-on")}</span>
              {risk.basisCells.length ? (
                risk.basisCells.map((key) => (
                  <button className="tag" key={key} onClick={() => form.go(key.split(".")[0] as Step, key)}>
                    {basisLabel(form, key)}
                  </button>
                ))
              ) : (
                <span className="muted">{translate("add-your-local-evidence-and-expert-judgement")}</span>
              )}
              {!hasNotes && (
                <button className="secondary" onClick={() => showNotes((prev) => [...prev, risk.id])}>
                  {translate("add-expert-notes")}
                </button>
              )}
            </div>
            {hasNotes && (
              <label className={styles.label}>
                {translate("expert-notes")}
                <textarea
                  aria-label={translate("expert-notes-for", { name: risk.name })}
                  rows={2}
                  placeholder={translate("what-experts-or-stakeholders-said-about-this-risk")}
                  value={risk.expertNote ?? ""}
                  onChange={(event) =>
                    form.setRisks(
                      form.keyRisks.map((r) =>
                        r.id === risk.id ? { ...r, expertNote: event.target.value } : r,
                      ),
                    )
                  }
                />
              </label>
            )}
            <LevelField
              form={riskForm}
              name={`e1.${risk.id}.today`}
              label={translate("risk-level-today")}
              reasonKey={`e1.${risk.id}.why_today`}
              stacked
            />
            <LevelField
              form={riskForm}
              name={`e1.${risk.id}.in_2050`}
              label={translate("risk-level-in-2050")}
              reasonKey={`e1.${risk.id}.why_2050`}
              stacked
            />
            {risk.cascading && (
              <label className={styles.label}>
                {translate("cascading-effects")}
                <EditorText
                  form={riskForm}
                  name={`e1.${risk.id}.cascading_description`}
                  label={translate("cascading-effects-of", { name: risk.name })}
                  placeholder={translate("which-other-risks-or-failures-can-this-risk")}
                />
              </label>
            )}
            <div className={styles.recordActions}>
              <button className="secondary" onClick={() => edit(risk)} aria-label={translate("edit", { name: risk.name })}>
                {translate("edit-risk")}
              </button>
              <button
                className="secondary"
                onClick={() => remove(risk.id)}
                aria-label={translate("remove", { name: risk.name })}
              >
                {translate("remove-2")}
              </button>
            </div>
          </article>
        );
      })}
      {!form.keyRisks.length && (
        <div className="field-card">
          <p className="muted">
            {translate("no-key-risks-yet-add-risks-based-on")}
          </p>
        </div>
      )}
      <button className="secondary" onClick={() => edit("new")}>
        {translate("add-a-risk-2")}
      </button>
      {editing && (
        <RiskEditor form={form} initial={editing === "new" ? undefined : editing} close={() => edit(null)} />
      )}
    </>
  );
}

function PriorityRisks({ form }: Props) {
  const chosen = priorityList(form);
  const ids = chosen.map((r) => r.id);
  const risks = [...chosen, ...form.keyRisks.filter((r) => !ids.includes(r.id))];
  const [dragging, setDragging] = useState<string | null>(null);
  const [announcement, announce] = useState("");
  const reorder = (id: string, index: number) => {
    form.setPriorities(movePriority(ids, id, index));
    announce(translate("moved-to-priority", { name: form.keyRisks.find((r) => r.id === id)?.name, value2: index + 1 }));
  };
  return (
    <>
      <StepHeading
        title={translate("e2-priority-risks")}
        lead={
          form.clima
            ? translate("choose-at-least-5-key-risks-to-act")
            : translate("choose-at-least-5-key-risks-to-act-2")
        }
      />
      <section className={`field-card ${styles.priorityCard}`}>
        <div className="field-title">
          <strong>{chosen.length} {translate("of-5-selected")}</strong>
          <span className="muted">{translate("risk-level-today-risk-level-2050")}</span>
        </div>
        {risks.map((risk) => {
          const rank = ids.indexOf(risk.id);
          const selected = rank >= 0;
          const names = riskNames(form, risk);
          const riskForm = currentRiskForm(form, risk.id);
          return (
            <article
              key={risk.id}
              className={`${styles.priority} ${dragging === risk.id ? styles.dragging : ""}`}
              draggable={selected}
              onDragStart={(event) => {
                if (!selected) return;
                event.dataTransfer.setData("text/plain", risk.id);
                event.dataTransfer.effectAllowed = "move";
                setDragging(risk.id);
              }}
              onDragEnd={() => setDragging(null)}
              onDragOver={(event) => {
                if (selected) {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                const id = event.dataTransfer.getData("text/plain");
                if (selected && ids.includes(id)) reorder(id, rank);
                setDragging(null);
              }}
            >
              <input
                className={styles.selection}
                type="checkbox"
                aria-label={translate("select", { name: risk.name })}
                checked={selected}
                onChange={(event) =>
                  form.setPriorities(
                    event.target.checked ? [...ids, risk.id] : ids.filter((id) => id !== risk.id),
                  )
                }
              />
              <span
                className={styles.handle}
                aria-hidden="true"
                title={selected ? translate("drag-to-reorder") : translate("select-to-rank")}
              >
                ⠿
              </span>
              <div className={styles.rank}>
                {selected && (
                  <>
                    <strong>#{rank + 1}</strong>
                    <span className={styles.arrows}>
                      <button
                        aria-label={translate("move-up", { name: risk.name })}
                        disabled={rank === 0}
                        onClick={() => reorder(risk.id, rank - 1)}
                      >
                        ↑
                      </button>
                      <button
                        aria-label={translate("move-down", { name: risk.name })}
                        disabled={rank === chosen.length - 1}
                        onClick={() => reorder(risk.id, rank + 1)}
                      >
                        ↓
                      </button>
                    </span>
                  </>
                )}
              </div>
              <div className={styles.priorityMain}>
                <strong>{risk.name}</strong>
                <div className={styles.tags}>
                  <span className="tag">{names.hazard}</span>
                  {names.receptors.map((name, i) => (
                    <span className="tag" key={`${name}-${i}`}>
                      {name}
                    </span>
                  ))}
                </div>
              </div>
              <LevelTag form={riskForm} name={`e1.${risk.id}.today`} />
              <LevelTag form={riskForm} name={`e1.${risk.id}.in_2050`} />
              {selected && (
                <div className={styles.why}>
                  <strong>
                    {translate("why-it-matters")} <span className="muted">{translate("required")}</span>
                  </strong>
                  <EditorText
                    form={riskForm}
                    name={`e2.${risk.id}.why_it_matters`}
                    label={translate("why-matters", { name: risk.name })}
                    placeholder={translate("why-does-this-risk-matter")}
                  />
                  {form.clima && (
                    <div className="field-title">
                      <SourceLink form={riskForm} name={`e2.${risk.id}.why_it_matters`} />
                      <Draft form={riskForm} name={`e2.${risk.id}.why_it_matters`} />
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
        {!risks.length && <p className="muted">{translate("add-key-risks-first-then-choose-your-priorities")}</p>}
      </section>
      <p className="muted">
        {translate("risk-levels-are-set-by-you-based-on")}
      </p>
      {chosen.length < 5 && (
        <div role="status" className="notice">
          {translate("select-at-least-5-risks-to-complete-the")}
          {form.keyRisks.length < 5 && (
            <button className="link" onClick={() => form.go("e1")}>
              {" "}
              {translate("add-more-key-risks")}
            </button>
          )}
        </div>
      )}
      {chosen.length >= 5 && chosen.some((r) => !form.value(`e2.${r.id}.why_it_matters`, "").trim()) && (
        <p role="status" className="notice">
          {translate("add-a-short-reason-for-every-selected-priority")}
        </p>
      )}
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>
      <details className={styles.strong}>
        <summary>
          <strong>{translate("make-this-stronger-optional")}</strong>
          <p className="muted">
            {translate("not-needed-for-your-results-or-to-report")}
          </p>
        </summary>
        <div className="field-card">
          <div className="field-title">
            <strong>
              {translate("tracking-progress")} <span className="muted">{translate("optional")}</span>
            </strong>
            <Draft form={form} name="e2.riverton_city.progress_tracking" />
          </div>
          <EditorText
            form={form}
            name="e2.riverton_city.progress_tracking"
            label={translate("tracking-progress")}
            placeholder={translate("who-reviews-the-priority-risks-and-how-often")}
          />
          <SourceLink
            form={form}
            name="e2.riverton_city.progress_tracking"
            hint={translate("the-climate-action-plan-monitoring-section")}
          />
        </div>
      </details>
    </>
  );
}

export function PrioritySteps({ form }: Props) {
  return (
    <div className={styles.root}>
      {form.step === "d1" ? (
        <Adaptation form={form} />
      ) : form.step === "e1" ? (
        <KeyRisks form={form} />
      ) : (
        <PriorityRisks form={form} />
      )}
    </div>
  );
}
