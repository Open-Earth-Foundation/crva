import { useState } from "react";

import { SourceLink, StepHeading } from "@/components/assessment/fields";
import { Dialog } from "@/components/dialog";
import { CONTEXT_AREA, contextSectors, sectorListKey, type ContextSector } from "@domain/context-model";
import type { AssessmentForm } from "@domain/workflow";

import styles from "./context.module.css";
import { ContextCard, SupportingText, TextAnswer } from "./fields";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "context");

export function Sectors({ form }: { form: AssessmentForm }) {
  const [selectedId, setSelectedId] = useState("");
  const [receptorId, setReceptorId] = useState("");
  const [adding, setAdding] = useState<ContextSector | null>(null);
  const sectors = contextSectors(form);
  const selected = sectors.find((sector) => sector.keySector === selectedId) ?? sectors[0];
  const definition = form.taxonomy.keySectors.find((sector) => sector.id === selected?.keySector);
  const receptor = selected?.subSectors.includes(receptorId) ? receptorId : (selected?.subSectors[0] ?? "");
  const available = form.taxonomy.keySectors.filter(
    (sector) => !sectors.some((chosen) => chosen.keySector === sector.id),
  );
  function add() {
    setAdding({ keySector: "", subSectors: [] });
  }
  function membership(id: string, checked: boolean) {
    if (!selected) return;
    form.set(
      sectorListKey,
      sectors.map((sector) =>
        sector.keySector === selected.keySector
          ? {
              ...sector,
              subSectors: checked
                ? [...sector.subSectors, id]
                : sector.subSectors.filter((item) => item !== id),
            }
          : sector,
      ),
    );
  }
  const descriptionKey = `a24.${receptor || "new_sector"}.description`,
    assetsKey = `a24.${receptor || "new_sector"}.key_assets`;
  return (
    <>
      <StepHeading
        title={translate("a2-4-key-sectors")}
        lead={translate("the-citys-main-sectors-and-systems-their-key")}
      />
      <ContextCard title={translate("key-sectors")} form={sectors.length ? form : undefined} name={sectorListKey}>
        <p className="muted">
          {translate("key-sectors-follow-the-crva-common-taxonomy-receptor")}
        </p>
        {sectors.length ? (
          <>
            <div className={styles.picks}>
              {sectors.map((sector) => (
                <div
                  key={sector.keySector}
                  className={`${styles.pick} ${selected?.keySector === sector.keySector ? styles.selected : ""}`}
                >
                  <button
                    className={styles.pickMain}
                    aria-pressed={selected?.keySector === sector.keySector}
                    onClick={() => {
                      setSelectedId(sector.keySector);
                      setReceptorId("");
                    }}
                  >
                    <strong>
                      {form.taxonomy.keySectors.find((item) => item.id === sector.keySector)?.label ??
                        sector.keySector}
                    </strong>
                    <span>
                      {sector.subSectors.length
                        ? translate("sector-and-sub-sector-added")
                        : translate("choose-sectors-to-assess")}
                    </span>
                    {form.clima && <span>{translate("draft-ready-to-review")}</span>}
                  </button>
                  <button
                    className={styles.remove}
                    aria-label={translate("remove-2", { keySector: form.taxonomy.keySectors.find((item) => item.id === sector.keySector)?.label ?? sector.keySector })}
                    onClick={() =>
                      form.set(
                        sectorListKey,
                        sectors.filter((item) => item.keySector !== sector.keySector),
                      )
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
              {available.length > 0 && (
                <button className={styles.addPick} onClick={add}>
                  <strong>{translate("add-another-key-sector")}</strong>
                  <span>{translate("from-the-crva-common-taxonomy")}</span>
                </button>
              )}
            </div>
            <SourceLink form={form} name={sectorListKey} />
          </>
        ) : (
          <button className={`secondary ${styles.fullButton}`} onClick={add}>
            {translate("add-a-key-sector")}
          </button>
        )}
      </ContextCard>
      {definition && (
        <fieldset className={styles.figure}>
          <legend>{translate("sectors-included-in-this-assessment")}</legend>
          <div className={styles.row}>
            {definition.subSectors.map((item) => (
              <label key={item.id} className={styles.radio}>
                <input
                  type="checkbox"
                  checked={selected.subSectors.includes(item.id)}
                  onChange={(event) => membership(item.id, event.target.checked)}
                />
                {item.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div>
        <label className={styles.figure}>
          {translate("sector-common-receptor")}
          <select
            aria-label={translate("sector-common-receptor")}
            value={receptor}
            onChange={(e) => setReceptorId(e.target.value)}
          >
            <option value="">{translate("select-a-sector")}</option>
            {definition?.subSectors
              .filter((item) => selected?.subSectors.includes(item.id))
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
          </select>
        </label>
      </div>
      {receptor ? (
        <>
          <p className="muted">
            {translate("describe-at-least-one-included-sector-and-its")}
          </p>
          <ContextCard title={translate("description")} form={form} name={descriptionKey}>
            <TextAnswer
              form={form}
              name={descriptionKey}
              label={translate("description")}
              rows={6}
              placeholder={translate("describe-this-sector-in-the-city")}
            />
            <SourceLink
              form={form}
              name={descriptionKey}
              hint={translate("the-climate-action-plan-sector-reports-or-plans")}
            />
          </ContextCard>
          <ContextCard title={translate("key-assets-and-infrastructure")} form={form} name={assetsKey}>
            <TextAnswer
              form={form}
              name={assetsKey}
              label={translate("key-assets")}
              list
              rows={6}
              placeholder={translate("list-the-key-assets-and-infrastructure-one-per")}
            />
            <SourceLink
              form={form}
              name={assetsKey}
              hint={translate("the-climate-action-plan-sector-reports-or-plans")}
            />
          </ContextCard>
        </>
      ) : (
        <p className="notice">{translate("choose-at-least-one-sector-to-assess-then")}</p>
      )}
      <SupportingText
        form={form}
        name={`a24.${CONTEXT_AREA}.sector_growth`}
        title={translate("expected-growth-of-key-sectors")}
        placeholder={translate("how-are-the-key-sectors-expected-to-grow")}
        hint={translate("the-climate-action-plan-or-the-city-development")}
      />
      {adding && (
        <Dialog title={translate("add-a-key-sector-2")} onClose={() => setAdding(null)}>
          <div className="stack">
            <label className={styles.figure}>
              {translate("key-sector")}
              <select
                aria-label={translate("key-sector-to-add")}
                value={adding.keySector}
                onChange={(event) => setAdding({ keySector: event.target.value, subSectors: [] })}
              >
                <option value="">{translate("choose-a-key-sector")}</option>
                {available.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className={styles.figure}>
              <legend>{translate("choose-sectors-to-assess")}</legend>
              {available
                .find((item) => item.id === adding.keySector)
                ?.subSectors.map((item) => (
                  <label className={styles.radio} key={item.id}>
                    <input
                      type="checkbox"
                      checked={adding.subSectors.includes(item.id)}
                      onChange={(event) =>
                        setAdding({
                          ...adding,
                          subSectors: event.target.checked
                            ? [...adding.subSectors, item.id]
                            : adding.subSectors.filter((id) => id !== item.id),
                        })
                      }
                    />
                    {item.label}
                  </label>
                ))}
            </fieldset>
            <div className="actions">
              <button className="secondary" onClick={() => setAdding(null)}>
                {translate("cancel")}
              </button>
              <button
                className="primary"
                disabled={!adding.keySector || !adding.subSectors.length}
                onClick={() => {
                  form.set(sectorListKey, [...sectors, adding]);
                  setSelectedId(adding.keySector);
                  setReceptorId(adding.subSectors[0]);
                  setAdding(null);
                }}
              >
                {translate("add-selected-sector")}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
