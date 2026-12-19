import { useState } from "react";

import { SourceLink, StepHeading } from "@/components/assessment/fields";
import { Dialog } from "@/components/dialog";
import { CONTEXT_AREA, contextSectors, sectorListKey, type ContextSector } from "@domain/context-model";
import type { AssessmentForm } from "@domain/workflow";

import styles from "./context.module.css";
import { ContextCard, SupportingText, TextAnswer } from "./fields";
import { i18n } from "@/i18n";

const t = i18n.getFixedT(null, "context");

export function Sectors({ form }: { form: AssessmentForm }) {
  const [selectedId, setSelectedId] = useState("");
  const [receptorId, setReceptorId] = useState("");
  const [adding, setAdding] = useState<ContextSector | null>(null);
  const sectors = contextSectors(form);
  const selected = sectors.find((sector) => sector.keySector === selectedId) ?? sectors[0];
  const definition = form.taxonomy.keySectors.find((sector) => sector.id === selected?.keySector);
  const receptor = selected?.subSectors.includes(receptorId) ? receptorId : (selected?.subSectors[0] ?? "");
  const available = form.taxonomy.keySectors.filter((sector) => !sectors.some((chosen) => chosen.keySector === sector.id));
  function add() {
    setAdding({ keySector: "", subSectors: [] });
  }
  function membership(id: string, checked: boolean) {
    if (!selected) return;
    form.set(
      sectorListKey,
      sectors.map((sector) =>
        sector.keySector === selected.keySector
          ? { ...sector, subSectors: checked ? [...sector.subSectors, id] : sector.subSectors.filter((item) => item !== id) }
          : sector,
      ),
    );
  }
  const descriptionKey = `a24.${receptor || "new_sector"}.description`, assetsKey = `a24.${receptor || "new_sector"}.key_assets`;
  return (
    <>
      <StepHeading title={t("a2-4-key-sectors")} lead={t("the-citys-main-sectors-and-systems-their-key")} />
      <ContextCard title={t("key-sectors")} form={sectors.length ? form : undefined} name={sectorListKey}>
        <p className="muted">{t("key-sectors-follow-the-crva-common-taxonomy-receptor")}</p>
        {sectors.length ? (
          <>
            <div className={styles.picks}>
              {sectors.map((sector) => (
                <div key={sector.keySector} className={`${styles.pick} ${selected?.keySector === sector.keySector ? styles.selected : ""}`}>
                  <button className={styles.pickMain} aria-pressed={selected?.keySector === sector.keySector}
                    onClick={() => { setSelectedId(sector.keySector); setReceptorId(""); }}>
                    <strong>{form.taxonomy.keySectors.find((item) => item.id === sector.keySector)?.label ?? sector.keySector}</strong>
                    <span>{sector.subSectors.length ? t("sector-and-sub-sector-added") : t("choose-sectors-to-assess")}</span>
                    {form.clima && <span>{t("draft-ready-to-review")}</span>}
                  </button>
                  <button className={styles.remove}
                    aria-label={t("remove-2", { keySector: form.taxonomy.keySectors.find((item) => item.id === sector.keySector)?.label ?? sector.keySector })}
                    onClick={() => form.set(sectorListKey, sectors.filter((item) => item.keySector !== sector.keySector)) }>
                    ×
                  </button>
                </div>
              ))}
              {available.length > 0 && (
                <button className={styles.addPick} onClick={add}>
                  <strong>{t("add-another-key-sector")}</strong>
                  <span>{t("from-the-crva-common-taxonomy")}</span>
                </button>
              )}
            </div>
            <SourceLink form={form} name={sectorListKey} />
          </>
        ) : (<button className={`secondary ${styles.fullButton}`} onClick={add}>{t("add-a-key-sector")}</button>)}
      </ContextCard>
      {definition && (
        <fieldset className={styles.figure}>
          <legend>{t("sectors-included-in-this-assessment")}</legend>
          <div className={styles.row}>
            {definition.subSectors.map((item) => (
              <label key={item.id} className={styles.radio}>
                <input type="checkbox" checked={selected.subSectors.includes(item.id)}
                  onChange={(event) => membership(item.id, event.target.checked)} />
                {item.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div>
        <label className={styles.figure}>
          {t("sector-common-receptor")}
          <select aria-label={t("sector-common-receptor")} value={receptor} onChange={(e) => setReceptorId(e.target.value)}>
            <option value="">{t("select-a-sector")}</option>
            {definition?.subSectors.filter((item) => selected?.subSectors.includes(item.id))
              .map((item) => (<option key={item.id} value={item.id}>{item.label}</option>))}
          </select>
        </label>
      </div>
      {receptor ? (
        <>
          <p className="muted">{t("describe-at-least-one-included-sector-and-its")}</p>
          <ContextCard title={t("description")} form={form} name={descriptionKey}>
            <TextAnswer form={form} name={descriptionKey} label={t("description")} rows={6}
              placeholder={t("describe-this-sector-in-the-city")} />
            <SourceLink form={form} name={descriptionKey} hint={t("the-climate-action-plan-sector-reports-or-plans")} />
          </ContextCard>
          <ContextCard title={t("key-assets-and-infrastructure")} form={form} name={assetsKey}>
            <TextAnswer form={form} name={assetsKey} label={t("key-assets")} list rows={6}
              placeholder={t("list-the-key-assets-and-infrastructure-one-per")} />
            <SourceLink form={form} name={assetsKey} hint={t("the-climate-action-plan-sector-reports-or-plans")} />
          </ContextCard>
        </>
      ) : (<p className="notice">{t("choose-at-least-one-sector-to-assess-then")}</p>)}
      <SupportingText form={form} name={`a24.${CONTEXT_AREA}.sector_growth`} title={t("expected-growth-of-key-sectors")}
        placeholder={t("how-are-the-key-sectors-expected-to-grow")}
        hint={t("the-climate-action-plan-or-the-city-development")} />
      {adding && (
        <Dialog title={t("add-a-key-sector-2")} onClose={() => setAdding(null)}>
          <div className="stack">
            <label className={styles.figure}>
              {t("key-sector")}
              <select aria-label={t("key-sector-to-add")} value={adding.keySector}
                onChange={(event) => setAdding({ keySector: event.target.value, subSectors: [] })}>
                <option value="">{t("choose-a-key-sector")}</option>
                {available.map((item) => (<option value={item.id} key={item.id}>{item.label}</option>))}
              </select>
            </label>
            <fieldset className={styles.figure}>
              <legend>{t("choose-sectors-to-assess")}</legend>
              {available.find((item) => item.id === adding.keySector)
                ?.subSectors.map((item) => (
                  <label className={styles.radio} key={item.id}>
                    <input type="checkbox" checked={adding.subSectors.includes(item.id)} onChange={(event) =>
                        setAdding({
                          ...adding,
                          subSectors: event.target.checked
                            ? [...adding.subSectors, item.id]
                            : adding.subSectors.filter((id) => id !== item.id),
                        }) } />
                    {item.label}
                  </label>
                ))}
            </fieldset>
            <div className="actions">
              <button className="secondary" onClick={() => setAdding(null)}>{t("cancel")}</button>
              <button className="primary" disabled={!adding.keySector || !adding.subSectors.length} onClick={() => {
                  form.set(sectorListKey, [...sectors, adding]);
                  setSelectedId(adding.keySector);
                  setReceptorId(adding.subSectors[0]);
                  setAdding(null); }}>
                {t("add-selected-sector")}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
