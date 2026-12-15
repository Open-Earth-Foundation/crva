import { useState } from "react";

import { SourceLink, StepHeading } from "@/components/assessment/fields";
import { Dialog } from "@/components/dialog";
import { CONTEXT_AREA, contextSectors, sectorListKey, type ContextSector } from "@/lib/crva/context-model";
import type { AssessmentForm } from "@/lib/crva/workflow";

import styles from "./context.module.css";
import { ContextCard, SupportingText, TextAnswer } from "./fields";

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
        title="A2.4 · Key sectors"
        lead="The city’s main sectors and systems, their key assets, and who has access to basic services."
      />
      <ContextCard title="Key sectors" form={sectors.length ? form : undefined} name={sectorListKey}>
        <p className="muted">
          Key sectors follow the CRVA common taxonomy (receptor families). The sectors inside them are used
          again in Climate impacts (C) and Priority risks (E).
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
                        ? "✓ Sector and sub-sector added"
                        : "Choose sectors to assess"}
                    </span>
                    {form.clima && <span>▤ Draft ready to review</span>}
                  </button>
                  <button
                    className={styles.remove}
                    aria-label={`Remove ${form.taxonomy.keySectors.find((item) => item.id === sector.keySector)?.label ?? sector.keySector}`}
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
                  <strong>+ Add another key sector</strong>
                  <span>From the CRVA common taxonomy</span>
                </button>
              )}
            </div>
            <SourceLink form={form} name={sectorListKey} />
          </>
        ) : (
          <button className={`secondary ${styles.fullButton}`} onClick={add}>
            + Add a key sector
          </button>
        )}
      </ContextCard>
      {definition && (
        <fieldset className={styles.figure}>
          <legend>Sectors included in this assessment</legend>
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
          Sector (common receptor)
          <select
            aria-label="Sector (common receptor)"
            value={receptor}
            onChange={(e) => setReceptorId(e.target.value)}
          >
            <option value="">Select a sector</option>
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
            Describe at least one included sector and its key assets for each key sector. You can describe the
            others too.
          </p>
          <ContextCard title="Description" form={form} name={descriptionKey}>
            <TextAnswer
              form={form}
              name={descriptionKey}
              label="Description"
              rows={6}
              placeholder="Describe this sector in the city."
            />
            <SourceLink
              form={form}
              name={descriptionKey}
              hint="the climate action plan, sector reports or plans"
            />
          </ContextCard>
          <ContextCard title="Key assets and infrastructure" form={form} name={assetsKey}>
            <TextAnswer
              form={form}
              name={assetsKey}
              label="Key assets"
              list
              rows={6}
              placeholder="List the key assets and infrastructure, one per line."
            />
            <SourceLink
              form={form}
              name={assetsKey}
              hint="the climate action plan, sector reports or plans"
            />
          </ContextCard>
        </>
      ) : (
        <p className="notice">Choose at least one sector to assess, then describe its role and key assets.</p>
      )}
      <SupportingText
        form={form}
        name={`a24.${CONTEXT_AREA}.sector_growth`}
        title="Expected growth of key sectors"
        placeholder="How are the key sectors expected to grow by 2050?"
        hint="the climate action plan or the city development plan"
      />
      {adding && (
        <Dialog title="Add a key sector" onClose={() => setAdding(null)}>
          <div className="stack">
            <label className={styles.figure}>
              Key sector
              <select
                aria-label="Key sector to add"
                value={adding.keySector}
                onChange={(event) => setAdding({ keySector: event.target.value, subSectors: [] })}
              >
                <option value="">Choose a key sector…</option>
                {available.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className={styles.figure}>
              <legend>Choose sectors to assess</legend>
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
                Cancel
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
                Add selected sector
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
