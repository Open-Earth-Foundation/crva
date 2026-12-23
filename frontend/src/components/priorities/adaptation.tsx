"use client";

import { Badge, Button, Card, Checkbox, TextField } from "@open-earth-foundation/gds-react";
import { useState } from "react";
import { LevelField, ScaleGuide, SourceLink, StepHeading } from "@/components/assessment/fields";
import { Dialog } from "@/components/dialog";
import { newRecordId } from "@domain/context-model";
import type { AssessmentForm, Factor } from "@domain/workflow";
import styles from "./priorities.module.css";
import { useTranslation } from "react-i18next";
import { ConfirmRemove } from "./confirm-remove";

type Props = { form: AssessmentForm };

function FactorEditor({ form, initial, effect, close }: Props & { initial?: Factor; effect: Factor["effect"]; close: () => void }) {
  const { t } = useTranslation("priorities");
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
            id: initial?.id ?? newRecordId(name),
            name: name.trim(), effect: selectedEffect, categoryId: category, hazardIds: hazards,
          };
          form.setFactors(
            initial ? form.adaptiveFactors.map((f) => (f.id === initial.id ? factor : f)) : [...form.adaptiveFactors, factor],
          );
          close(); }}>
        <TextField label={t("factor-name")} required autoFocus value={name} onChange={(e) => setName(e.target.value)}
          placeholder={t("e-g-heat-early-warning-system")} />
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
              <Checkbox key={h.id} checked={hazards.includes(h.id)} onCheckedChange={(checked) => setHazards(checked ? [...hazards, h.id] : hazards.filter((id) => id !== h.id)) }>
                {h.label}
              </Checkbox>
            ))}
          </div>
        </fieldset>
        <div className="actions">
          <Button type="button" variant="secondary" onClick={close}>{t("cancel")}</Button>
          <Button type="submit" variant="primary" disabled={!valid}>{initial ? t("save-factor") : t("add-factor")}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function Adaptation({ form }: Props) {
  const { t } = useTranslation("priorities");
  const [editing, edit] = useState<{ effect: Factor["effect"]; initial?: Factor } | null>(null);
  const [removing, setRemoving] = useState<Factor | null>(null);
  return (
    <>
      <StepHeading title={t("d1-ability-to-adapt")} lead={t("list-what-helps-and-what-makes-it-harder")} />
      <ScaleGuide form={form} />
      <p className="muted">{t("example-categories-physical-environmental-social-economic-government-services")}</p>
      {(["helps", "holds"] as const).map((effect) => {
        const factors = form.adaptiveFactors.filter((f) => f.effect === effect);
        return (
          <Card className={styles.factorGroup} key={effect}><div className="stack">
            <div className="field-title">
              <strong>{effect === "helps" ? t("helps-the-city-adapt") : t("holds-the-city-back")}</strong>
              <span className="muted">{t("required-at-least-4")}</span>
            </div>
            {factors.length ? (
              factors.map((factor) => (
                <article className={styles.factor} key={factor.id}>
                  <div className="field-title">
                    <strong>{factor.name}</strong>
                    <Badge>
                      {form.taxonomy.factorCategories.find((c) => c.id === factor.categoryId)?.label ?? factor.categoryId}
                    </Badge>
                  </div>
                  <LevelField form={form} name={`d1.${factor.id}.strength`} label={t("how-strong")} reasonKey={`d1.${factor.id}.description`}
                    stacked />
                  <SourceLink form={form} name={`d1.${factor.id}.description`}
                    hint={t("municipal-plans-budgets-local-services-or-expert-input")} />
                  <div className={styles.recordActions}>
                    <Button variant="ghost" size="sm" onClick={() => edit({ effect: factor.effect, initial: factor })}
                      aria-label={t("edit", { name: factor.name })}>
                      {t("edit-2")}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setRemoving(factor)}
                      aria-label={t("remove", { name: factor.name })}>
                      {t("remove-2")}
                    </Button>
                  </div>
                </article>
              ))
            ) : (<p className="muted">{t("no-factors-yet-add-at-least-4")}</p>)}
            <Button variant="secondary" onClick={() => edit({ effect })}>{t("add-a-factor-2")}</Button>
            {factors.length > 0 && factors.length < 4 && (
              <p className="muted">
                {t("add-more-factors", { count: 4 - factors.length })}
              </p>
            )}
          </div></Card>
        );
      })}
      {editing && (<FactorEditor form={form} effect={editing.effect} initial={editing.initial} close={() => edit(null)} />)}
      {removing && (
        <ConfirmRemove title={t("remove-factor-title")} message={t("remove-factor-confirm", { name: removing.name })}
          onConfirm={() => form.setFactors(form.adaptiveFactors.filter((f) => f.id !== removing.id))} onClose={() => setRemoving(null)} />
      )}
    </>
  );
}
