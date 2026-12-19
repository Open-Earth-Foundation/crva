"use client";

import { useState } from "react";
import { LevelField, ScaleGuide, SourceLink, StepHeading } from "@/components/assessment/fields";
import { Dialog } from "@/components/dialog";
import { uniqueRecordId } from "@domain/priorities-model";
import type { AssessmentForm, Factor } from "@domain/workflow";
import styles from "./priorities.module.css";
import { i18n } from "@/i18n";

const t = i18n.getFixedT(null, "priorities");

type Props = { form: AssessmentForm };

function FactorEditor({ form, initial, effect, close }: Props & { initial?: Factor; effect: Factor["effect"]; close: () => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState(initial?.categoryId ?? "");
  const [selectedEffect, setEffect] = useState(effect);
  const [hazards, setHazards] = useState(initial?.hazardIds ?? []);
  const valid = name.trim() && form.taxonomy.factorCategories.some((c) => c.id === category);
  return (
    <Dialog title={initial ? t("edit-factor") : t("add-a-factor")} onClose={close}>
      <form className="stack" onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          const factor: Factor = {
            id: initial?.id ?? uniqueRecordId(name, form.adaptiveFactors.map((f) => f.id)),
            name: name.trim(), effect: selectedEffect, categoryId: category, hazardIds: hazards,
          };
          form.setFactors(
            initial ? form.adaptiveFactors.map((f) => (f.id === initial.id ? factor : f)) : [...form.adaptiveFactors, factor],
          );
          close(); }}>
        <label className={styles.label}>
          {t("factor-name")}
          <input required autoFocus value={name} onChange={(e) => setName(e.target.value)}
            placeholder={t("e-g-heat-early-warning-system")} />
        </label>
        <div className="form-grid">
          <label className={styles.label}>
            {t("effect")}
            <select value={selectedEffect} onChange={(e) => setEffect(e.target.value as Factor["effect"])}>
              <option value="helps">{t("helps-the-city-adapt")}</option>
              <option value="holds">{t("holds-the-city-back")}</option>
            </select>
          </label>
          <label className={styles.label}>
            {t("category")}
            <select required value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">{t("choose-a-category")}</option>
              {form.taxonomy.factorCategories.map((c) => (<option value={c.id} key={c.id}>{c.label}</option>))}
            </select>
          </label>
        </div>
        <fieldset className={styles.fieldset}>
          <legend>{t("hazards-this-factor-affects")} <span className="muted">{t("optional")}</span></legend>
          <div className={styles.checks}>
            {form.taxonomy.hazards.map((h) => (
              <label key={h.id}>
                <input type="checkbox" checked={hazards.includes(h.id)}
                  onChange={(e) => setHazards(e.target.checked ? [...hazards, h.id] : hazards.filter((id) => id !== h.id)) } />
                {h.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="actions">
          <button type="button" className="secondary" onClick={close}>{t("cancel")}</button>
          <button type="submit" className="primary" disabled={!valid}>{initial ? t("save-factor") : t("add-factor")}</button>
        </div>
      </form>
    </Dialog>
  );
}

export function Adaptation({ form }: Props) {
  const [editing, edit] = useState<{ effect: Factor["effect"]; initial?: Factor } | null>(null);
  return (
    <>
      <StepHeading title={t("d1-ability-to-adapt")} lead={t("list-what-helps-and-what-makes-it-harder")} />
      <ScaleGuide form={form} />
      <p className="muted">{t("example-categories-physical-environmental-social-economic-government-services")}</p>
      {(["helps", "holds"] as const).map((effect) => {
        const factors = form.adaptiveFactors.filter((f) => f.effect === effect);
        return (
          <section className={`field-card ${styles.factorGroup}`} key={effect}>
            <div className="field-title">
              <strong>{effect === "helps" ? t("helps-the-city-adapt") : t("holds-the-city-back")}</strong>
              <span className="muted">{t("required-at-least-4")}</span>
            </div>
            {factors.length ? (
              factors.map((factor) => (
                <article className={styles.factor} key={factor.id}>
                  <div className="field-title">
                    <strong>{factor.name}</strong>
                    <span className="tag">
                      {form.taxonomy.factorCategories.find((c) => c.id === factor.categoryId)?.label ?? factor.categoryId}
                    </span>
                  </div>
                  <LevelField form={form} name={`d1.${factor.id}.strength`} label={t("how-strong")} reasonKey={`d1.${factor.id}.description`}
                    stacked />
                  <SourceLink form={form} name={`d1.${factor.id}.description`}
                    hint={t("municipal-plans-budgets-local-services-or-expert-input")} />
                  <div className={styles.recordActions}>
                    <button className="link" onClick={() => edit({ effect: factor.effect, initial: factor })}
                      aria-label={t("edit", { name: factor.name })}>
                      {t("edit-2")}
                    </button>
                    <button className="link" onClick={() => form.setFactors(form.adaptiveFactors.filter((f) => f.id !== factor.id))}
                      aria-label={t("remove", { name: factor.name })}>
                      {t("remove-2")}
                    </button>
                  </div>
                </article>
              ))
            ) : (<p className="muted">{t("no-factors-yet-add-at-least-4")}</p>)}
            <button className="secondary" onClick={() => edit({ effect })}>{t("add-a-factor-2")}</button>
            {factors.length > 0 && factors.length < 4 && (
              <p className="muted">
                {t("add")} {4 - factors.length} {t("more")} {factors.length === 3 ? "factor" : "factors"}.
              </p>
            )}
          </section>
        );
      })}
      {editing && (<FactorEditor form={form} effect={editing.effect} initial={editing.initial} close={() => edit(null)} />)}
    </>
  );
}
