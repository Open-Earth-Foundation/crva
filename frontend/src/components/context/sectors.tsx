import { Alert, Button, Checkbox, IconButton, Icon as GdsIcon } from "@open-earth-foundation/gds-react";
import { useState } from "react";

import { SourceLink, StepHeading } from "@/components/assessment/fields";
import { Dialog } from "@/components/dialog";
import { contextSectors, sectorListKey, type ContextSector } from "@domain/context-model";
import { areaKey, type AssessmentForm } from "@domain/workflow";

import styles from "./context.module.css";
import { ContextCard, SupportingText, TextAnswer } from "./fields";
import { useTranslation } from "react-i18next";
import { Choice } from "@/components/choice";
import { FieldLabel } from "@/components/gds-helpers";

export function Sectors({ form }: { form: AssessmentForm }) {
  const { t } = useTranslation("context");
  const [selectedId, setSelectedId] = useState("");
  const [receptorId, setReceptorId] = useState("");
  const [adding, setAdding] = useState<ContextSector | null>(null);
  const listKey = sectorListKey(form), sectors = contextSectors(form);
  const selected = sectors.find((sector) => sector.keySector === selectedId) ?? sectors[0];
  const byId = new Map(form.taxonomy.keySectors.map(sector => [sector.id, sector]));
  const definition = byId.get(selected?.keySector);
  const receptor = selected?.subSectors.includes(receptorId) ? receptorId : (selected?.subSectors[0] ?? "");
  const available = form.taxonomy.keySectors.filter((sector) => !sectors.some((chosen) => chosen.keySector === sector.id));
  function add() {
    setAdding({ keySector: "", subSectors: [] });
  }
  function sectorOptions(sector: ContextSector, legend: string, onChange: (sector: ContextSector) => void) {
    const options = byId.get(sector.keySector)?.subSectors;
    const ids = sector.subSectors;
    const boxes = options?.map(({ id, label }) => (
      <Checkbox key={id} checked={ids.includes(id)} onCheckedChange={(checked) => {
          const subSectors = checked ? [...ids, id] : ids.filter(value => value !== id);
          onChange({ ...sector, subSectors });
        }}>
        {label}
      </Checkbox>
    ));
    return (
      <fieldset className={styles.figure}>
        <legend>{legend}</legend>
        {sector === adding ? boxes : <div className={styles.row}>{boxes}</div>}
      </fieldset>
    );
  }
  const descriptionKey = `a24.${receptor || "new_sector"}.description`, assetsKey = `a24.${receptor || "new_sector"}.key_assets`;
  return (
    <>
      <StepHeading title={t("a2-4-key-sectors")} lead={t("the-citys-main-sectors-and-systems-their-key")} />
      <ContextCard title={t("key-sectors")} form={sectors.length ? form : undefined} name={listKey}>
        <p className="muted">{t("key-sectors-follow-the-crva-common-taxonomy-receptor")}</p>
        {sectors.length ? (
          <>
            <div className={styles.picks}>
              {sectors.map((sector) => (
                <div key={sector.keySector} className={`${styles.pick} ${selected?.keySector === sector.keySector ? styles.selected : ""}`}>
                  <button className={styles.pickMain} aria-pressed={selected?.keySector === sector.keySector}
                    onClick={() => { setSelectedId(sector.keySector); setReceptorId(""); }}>
                    <strong>{byId.get(sector.keySector)?.label ?? sector.keySector}</strong>
                    <span>{sector.subSectors.length ? t("sector-and-sub-sector-added") : t("choose-sectors-to-assess")}</span>
                    {form.clima && <span>{t("draft-ready-to-review")}</span>}
                  </button>
                  <IconButton variant="tertiary" size="sm" className={styles.remove}
                    aria-label={t("remove-2", { keySector: byId.get(sector.keySector)?.label ?? sector.keySector })}
                    onClick={() => form.set(listKey, sectors.filter((item) => item.keySector !== sector.keySector)) }>
                    <GdsIcon name="close" />
                  </IconButton>
                </div>
              ))}
              {available.length > 0 && (
                <button className={styles.addPick} onClick={add}>
                  <strong>{t("add-another-key-sector")}</strong>
                  <span>{t("from-the-crva-common-taxonomy")}</span>
                </button>
              )}
            </div>
            <SourceLink form={form} name={listKey} />
          </>
        ) : (<Button variant="secondary" className={styles.fullButton} onClick={add}>{t("add-a-key-sector")}</Button>)}
      </ContextCard>
      {definition && sectorOptions(selected, t("sectors-included-in-this-assessment"), updated =>
        form.set(listKey, sectors.map(item => item.keySector === updated.keySector ? updated : item))
      )}
      <div>
        <Choice label={t("sector-common-receptor")} value={receptor} onChange={setReceptorId} placeholder={t("select-a-sector")}
          options={(definition?.subSectors ?? []).filter((item) => selected?.subSectors.includes(item.id))
            .map((item) => ({ value: item.id, label: item.label }))} />
      </div>
      {receptor ? (
        <>
          <p className="muted">{t("describe-at-least-one-included-sector-and-its")}</p>
          <ContextCard title={t("description")} form={form} name={descriptionKey} sourceHint={t("the-climate-action-plan-sector-reports-or-plans")}>
            <TextAnswer form={form} name={descriptionKey} label={t("description")} rows={6}
              placeholder={t("describe-this-sector-in-the-city")} />
          </ContextCard>
          <ContextCard title={t("key-assets-and-infrastructure")} form={form} name={assetsKey} sourceHint={t("the-climate-action-plan-sector-reports-or-plans")}>
            <TextAnswer form={form} name={assetsKey} label={t("key-assets")} list rows={6}
              placeholder={t("list-the-key-assets-and-infrastructure-one-per")} />
          </ContextCard>
        </>
      ) : (<Alert kind="warning" role="note" title={t("choose-at-least-one-sector-to-assess-then")} />)}
      <SupportingText form={form} name={areaKey(form, "a24", "sector_growth")} title={t("expected-growth-of-key-sectors")}
        placeholder={t("how-are-the-key-sectors-expected-to-grow")}
        hint={t("the-climate-action-plan-or-the-city-development")} />
      {adding && (
        <Dialog title={t("add-a-key-sector-2")} onClose={() => setAdding(null)}>
          <div className="stack">
            <Choice label={<FieldLabel accessible={t("key-sector-to-add")}>{t("key-sector")}</FieldLabel>} value={adding.keySector}
              onChange={(keySector) => setAdding({ keySector, subSectors: [] })} placeholder={t("choose-a-key-sector")}
              options={available.map((item) => ({ value: item.id, label: item.label }))} />
            {sectorOptions(adding, t("choose-sectors-to-assess"), setAdding)}
            <div className="actions">
              <Button variant="secondary" onClick={() => setAdding(null)}>{t("cancel")}</Button>
              <Button variant="primary" disabled={!adding.keySector || !adding.subSectors.length} onClick={() => {
                  form.set(listKey, [...sectors, adding]);
                  setSelectedId(adding.keySector);
                  setReceptorId(adding.subSectors[0]);
                  setAdding(null); }}>
                {t("add-selected-sector")}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
