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
import type { AssessmentForm, Factor, Risk, Step } from "@domain/workflow";
import styles from "./priorities.module.css";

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
      aria-label={`${name.endsWith("today") ? "Risk level today" : "Risk level in 2050"}: ${levelLabel(form, name)}`}
      className={`${styles.levelTag} ${styles[`level_${form.levels[name]?.value}`] ?? ""}`}
    >
      {levelLabel(form, name)}
    </span>
  );
}

function FactorEditor({
  form,
  initial,
  effect,
  close,
}: Props & { initial?: Factor; effect: Factor["effect"]; close: () => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState(initial?.categoryId ?? "");
  const [selectedEffect, setEffect] = useState(effect);
  const [hazards, setHazards] = useState(initial?.hazardIds ?? []);
  const valid = name.trim() && form.taxonomy.factorCategories.some((c) => c.id === category);
  return (
    <Dialog title={initial ? "Edit factor" : "Add a factor"} onClose={close}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          const factor: Factor = {
            id:
              initial?.id ??
              uniqueRecordId(
                name,
                form.adaptiveFactors.map((f) => f.id),
              ),
            name: name.trim(),
            effect: selectedEffect,
            categoryId: category,
            hazardIds: hazards,
          };
          form.setFactors(
            initial
              ? form.adaptiveFactors.map((f) => (f.id === initial.id ? factor : f))
              : [...form.adaptiveFactors, factor],
          );
          close();
        }}
      >
        <label className={styles.label}>
          Factor name
          <input
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Heat early warning system"
          />
        </label>
        <div className="form-grid">
          <label className={styles.label}>
            Effect
            <select value={selectedEffect} onChange={(e) => setEffect(e.target.value as Factor["effect"])}>
              <option value="helps">Helps the city adapt</option>
              <option value="holds">Holds the city back</option>
            </select>
          </label>
          <label className={styles.label}>
            Category
            <select required value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Choose a category…</option>
              {form.taxonomy.factorCategories.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <fieldset className={styles.fieldset}>
          <legend>
            Hazards this factor affects <span className="muted">Optional</span>
          </legend>
          <div className={styles.checks}>
            {form.taxonomy.hazards.map((h) => (
              <label key={h.id}>
                <input
                  type="checkbox"
                  checked={hazards.includes(h.id)}
                  onChange={(e) =>
                    setHazards(e.target.checked ? [...hazards, h.id] : hazards.filter((id) => id !== h.id))
                  }
                />
                {h.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="actions">
          <button type="button" className="secondary" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!valid}>
            {initial ? "Save factor" : "Add factor"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Adaptation({ form }: Props) {
  const [editing, edit] = useState<{ effect: Factor["effect"]; initial?: Factor } | null>(null);
  return (
    <>
      <StepHeading
        title="D1 · Ability to adapt"
        lead="List what helps and what makes it harder for the city to adapt: at least 4 of each. You rate how strong each one is."
      />
      <ScaleGuide form={form} />
      <p className="muted">
        Example categories: physical & environmental · social & economic · government · services
      </p>
      {(["helps", "holds"] as const).map((effect) => {
        const factors = form.adaptiveFactors.filter((f) => f.effect === effect);
        return (
          <section className={`field-card ${styles.factorGroup}`} key={effect}>
            <div className="field-title">
              <strong>{effect === "helps" ? "Helps the city adapt" : "Holds the city back"}</strong>
              <span className="muted">Required · at least 4</span>
            </div>
            {factors.length ? (
              factors.map((factor) => (
                <article className={styles.factor} key={factor.id}>
                  <div className="field-title">
                    <strong>{factor.name}</strong>
                    <span className="tag">
                      {form.taxonomy.factorCategories.find((c) => c.id === factor.categoryId)?.label ??
                        factor.categoryId}
                    </span>
                  </div>
                  <LevelField
                    form={form}
                    name={`d1.${factor.id}.strength`}
                    label="How strong?"
                    reasonKey={`d1.${factor.id}.description`}
                    stacked
                  />
                  <SourceLink
                    form={form}
                    name={`d1.${factor.id}.description`}
                    hint="municipal plans, budgets, local services or expert input"
                  />
                  <div className={styles.recordActions}>
                    <button
                      className="link"
                      onClick={() => edit({ effect: factor.effect, initial: factor })}
                      aria-label={`Edit ${factor.name}`}
                    >
                      Edit
                    </button>
                    <button
                      className="link"
                      onClick={() => form.setFactors(form.adaptiveFactors.filter((f) => f.id !== factor.id))}
                      aria-label={`Remove ${factor.name}`}
                    >
                      Remove
                    </button>
                  </div>
                </article>
              ))
            ) : (
              <p className="muted">No factors yet. Add at least 4.</p>
            )}
            <button className="secondary" onClick={() => edit({ effect })}>
              + Add a factor
            </button>
            {factors.length > 0 && factors.length < 4 && (
              <p className="muted">
                Add {4 - factors.length} more {factors.length === 3 ? "factor" : "factors"}.
              </p>
            )}
          </section>
        );
      })}
      {editing && (
        <FactorEditor
          form={form}
          effect={editing.effect}
          initial={editing.initial}
          close={() => edit(null)}
        />
      )}
    </>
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
    <Dialog title={initial ? "Edit risk" : "Add a risk"} onClose={close}>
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
          Risk name
          <input
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Water shortages in summer droughts"
          />
        </label>
        <label className={styles.label}>
          Hazard
          <select required value={hazard} onChange={(e) => setHazard(e.target.value)}>
            <option value="">Choose a hazard…</option>
            {hazardOptions.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label}
              </option>
            ))}
          </select>
        </label>
        <fieldset className={styles.fieldset}>
          <legend>Groups or sectors affected</legend>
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
                Your local group name is kept in this assessment. Choose its closest common group for
                consistent reporting; only the groups affected by this risk need a match.
              </p>
              {customOptions.map((g) => (
                <label className={styles.label} key={g.id}>
                  {g.label} · closest common group
                  <select
                    aria-label={`Common group for ${g.label}`}
                    value={customChoices[g.id] ?? ""}
                    onChange={(event) =>
                      setCustomChoices((prev) => ({ ...prev, [g.id]: event.target.value }))
                    }
                  >
                    <option value="">Not affected / choose a group…</option>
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
            <p className="notice">Add vulnerable groups or key sectors in part A first.</p>
          )}
        </fieldset>
        <label className={styles.label}>
          Risk description
          <textarea
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Describe the risk: what happens, to whom, and why it matters."
          />
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={cascading} onChange={(e) => setCascading(e.target.checked)} />
          This risk can trigger other risks
        </label>
        {cascading && (
          <fieldset className={styles.fieldset}>
            <legend>
              Linked risks <span className="muted">Optional</span>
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
            Changing the hazard or affected groups or sectors requires a new assessment. Saving clears both
            risk levels and their reasons, expert notes and the priority reason. The previous assessment is
            kept for reference. Review the description and link evidence for the changed risk.
          </p>
        )}
        <div className="actions">
          <button type="button" className="secondary" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!valid}>
            {materialChange ? "Save and reassess" : initial ? "Save risk" : "Add risk"}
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
        title="E1 · Key risks"
        lead="The main climate risks to your vulnerable groups and sectors, based on parts B and C."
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
                    ? "✓ Confirmed"
                    : history.length
                      ? "Reassessment required · set both levels"
                      : "✦ AI draft · set both levels to confirm"}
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
                    This risk’s hazard or affected groups or sectors changed. Reassess both levels and add
                    current reasons. Its priority reason also needs to be written again.
                  </p>
                )}
                <details className={styles.previousAssessment}>
                  <summary>Previous assessments · for reference only</summary>
                  <div className="stack">
                    {history.map((entry, index) => {
                      const prefix = `e1.${risk.id}`;
                      return (
                        <section className="field-card" key={index}>
                          <strong>
                            Before change {index + 1}: {entry.risk.name}
                          </strong>
                          <p className="muted">
                            Hazard:{" "}
                            {form.taxonomy.hazards.find((hazard) => hazard.id === entry.risk.hazardId)
                              ?.label ?? entry.risk.hazardId}
                          </p>
                          {entry.answers[`${prefix}.description`]?.value ? (
                            <p>{String(entry.answers[`${prefix}.description`].value)}</p>
                          ) : null}
                          {(
                            [
                              ["today", "Today", "why_today"],
                              ["in2050", "In 2050", "why_2050"],
                            ] as const
                          ).map(([period, label, field]) => (
                            <p key={period}>
                              <b>
                                {label}:{" "}
                                {(form.taxonomy.levels.find(
                                  (level) => level.id === entry.levels[period]?.value,
                                )?.label ??
                                  entry.levels[period]?.value) ||
                                  "Not set"}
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
                              <b>Previous priority reason:</b>{" "}
                              {String(entry.answers[`e2.${risk.id}.why_it_matters`].value)}
                            </p>
                          ) : null}
                          {entry.risk.expertNote && (
                            <p>
                              <b>Previous expert notes:</b> {entry.risk.expertNote}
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
                <strong>Review this risk’s links</strong>
                {issues.map((issue) => (
                  <p key={issue}>{issue}</p>
                ))}
                <p>
                  Edit this risk to choose current hazards and groups or sectors, or restore them in parts A
                  and B.
                </p>
                <div className={styles.recordActions}>
                  <button className="link" onClick={() => edit(risk)}>
                    Update risk links
                  </button>
                  <button className="link" onClick={() => form.go("b12")}>
                    Review hazards
                  </button>
                  <button className="link" onClick={() => form.go("a25")}>
                    Review groups
                  </button>
                  <button className="link" onClick={() => form.go("a24")}>
                    Review sectors
                  </button>
                </div>
              </div>
            )}
            <EditorText
              form={riskForm}
              name={`e1.${risk.id}.description`}
              label={risk.name}
              placeholder="Describe the risk: what happens, to whom, and why it matters."
            />
            <SourceLink form={riskForm} name={`e1.${risk.id}.description`} />
            <div className={styles.basis}>
              <span>Based on:</span>
              {risk.basisCells.length ? (
                risk.basisCells.map((key) => (
                  <button className="tag" key={key} onClick={() => form.go(key.split(".")[0] as Step, key)}>
                    {basisLabel(form, key)}
                  </button>
                ))
              ) : (
                <span className="muted">Add your local evidence and expert judgement.</span>
              )}
              {!hasNotes && (
                <button className="secondary" onClick={() => showNotes((prev) => [...prev, risk.id])}>
                  + Add expert notes
                </button>
              )}
            </div>
            {hasNotes && (
              <label className={styles.label}>
                Expert notes
                <textarea
                  aria-label={`Expert notes for ${risk.name}`}
                  rows={2}
                  placeholder="What experts or stakeholders said about this risk, and who said it."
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
              label="Risk level today"
              reasonKey={`e1.${risk.id}.why_today`}
              stacked
            />
            <LevelField
              form={riskForm}
              name={`e1.${risk.id}.in_2050`}
              label="Risk level in 2050"
              reasonKey={`e1.${risk.id}.why_2050`}
              stacked
            />
            {risk.cascading && (
              <label className={styles.label}>
                Cascading effects
                <EditorText
                  form={riskForm}
                  name={`e1.${risk.id}.cascading_description`}
                  label={`Cascading effects of ${risk.name}`}
                  placeholder="Which other risks or failures can this risk trigger?"
                />
              </label>
            )}
            <div className={styles.recordActions}>
              <button className="secondary" onClick={() => edit(risk)} aria-label={`Edit ${risk.name}`}>
                Edit risk
              </button>
              <button
                className="secondary"
                onClick={() => remove(risk.id)}
                aria-label={`Remove ${risk.name}`}
              >
                Remove
              </button>
            </div>
          </article>
        );
      })}
      {!form.keyRisks.length && (
        <div className="field-card">
          <p className="muted">
            No key risks yet. Add risks based on your hazards, impacts and the city’s ability to adapt.
          </p>
        </div>
      )}
      <button className="secondary" onClick={() => edit("new")}>
        + Add a risk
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
    announce(`${form.keyRisks.find((r) => r.id === id)?.name} moved to priority ${index + 1}.`);
  };
  return (
    <>
      <StepHeading
        title="E2 · Priority risks"
        lead={
          form.clima
            ? "Choose at least 5 key risks to act on first and put them in order. You choose; Clima drafts the reasons."
            : "Choose at least 5 key risks to act on first, put them in order and say why each one matters."
        }
      />
      <section className={`field-card ${styles.priorityCard}`}>
        <div className="field-title">
          <strong>{chosen.length} of 5 selected</strong>
          <span className="muted">Risk level today · Risk level 2050</span>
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
                aria-label={`Select ${risk.name}`}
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
                title={selected ? "Drag to reorder" : "Select to rank"}
              >
                ⠿
              </span>
              <div className={styles.rank}>
                {selected && (
                  <>
                    <strong>#{rank + 1}</strong>
                    <span className={styles.arrows}>
                      <button
                        aria-label={`Move ${risk.name} up`}
                        disabled={rank === 0}
                        onClick={() => reorder(risk.id, rank - 1)}
                      >
                        ↑
                      </button>
                      <button
                        aria-label={`Move ${risk.name} down`}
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
                    Why it matters: <span className="muted">Required</span>
                  </strong>
                  <EditorText
                    form={riskForm}
                    name={`e2.${risk.id}.why_it_matters`}
                    label={`Why ${risk.name} matters`}
                    placeholder="Why does this risk matter?"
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
        {!risks.length && <p className="muted">Add key risks first, then choose your priorities.</p>}
      </section>
      <p className="muted">
        Risk levels are set by you, based on your impact levels (part C) and ability to adapt (part D).
      </p>
      {chosen.length < 5 && (
        <div role="status" className="notice">
          Select at least 5 risks to complete the ranking. You can save fewer and generate a draft with gaps.
          {form.keyRisks.length < 5 && (
            <button className="link" onClick={() => form.go("e1")}>
              {" "}
              Add more key risks →
            </button>
          )}
        </div>
      )}
      {chosen.length >= 5 && chosen.some((r) => !form.value(`e2.${r.id}.why_it_matters`, "").trim()) && (
        <p role="status" className="notice">
          Add a short reason for every selected priority risk to complete the ranking. You can generate a
          draft with gaps.
        </p>
      )}
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>
      <details className={styles.strong}>
        <summary>
          <strong>Make this stronger · optional</strong>
          <p className="muted">
            Not needed for your results or to report to GCoM. Needed for the full C40 guideline.
          </p>
        </summary>
        <div className="field-card">
          <div className="field-title">
            <strong>
              Tracking progress <span className="muted">Optional</span>
            </strong>
            <Draft form={form} name="e2.riverton_city.progress_tracking" />
          </div>
          <EditorText
            form={form}
            name="e2.riverton_city.progress_tracking"
            label="Tracking progress"
            placeholder="Who reviews the priority risks, and how often?"
          />
          <SourceLink
            form={form}
            name="e2.riverton_city.progress_tracking"
            hint="the climate action plan (monitoring section)"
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
