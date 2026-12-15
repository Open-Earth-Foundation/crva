import { useState } from "react";

import { SourceLink, StepHeading } from "@/components/assessment/fields";
import {
  CONTEXT_AREA,
  contextGroups,
  customGroupId,
  groupListKey,
  groupName,
  type CustomGroup,
  type Figure,
} from "@/lib/crva/context-model";
import type { AssessmentForm } from "@/lib/crva/workflow";

import styles from "./context.module.css";
import { ContextCard, SupportingText, TextAnswer } from "./fields";

export function VulnerableGroups({ form }: { form: AssessmentForm }) {
  const [ownGroup, setOwnGroup] = useState("");
  const [message, setMessage] = useState("");
  const customKey = `a25.${CONTEXT_AREA}.custom_groups`;
  const custom = form.value<CustomGroup[]>(customKey, []);
  const options = [...form.taxonomy.groupOptions, ...custom];
  const chosen = contextGroups(form);
  function toggle(id: string) {
    form.set(groupListKey, chosen.includes(id) ? chosen.filter((group) => group !== id) : [...chosen, id]);
  }
  function add() {
    const label = ownGroup.trim();
    if (!label) return;
    const existing = options.find((option) => option.label.toLocaleLowerCase() === label.toLocaleLowerCase());
    if (existing) {
      if (!chosen.includes(existing.id)) form.set(groupListKey, [...chosen, existing.id]);
      setMessage(`${existing.label} is selected.`);
      setOwnGroup("");
      return;
    }
    const id = customGroupId(
      label,
      options.map((option) => option.id),
    );
    form.set(customKey, [...custom, { id, label }]);
    form.set(groupListKey, [...chosen, id]);
    setMessage(`${label} added.`);
    setOwnGroup("");
  }
  return (
    <>
      <StepHeading
        title="A2.5 · Vulnerable groups and communities"
        lead="People and communities more likely to be harmed by climate hazards, and where they live."
      />
      <ContextCard title="Vulnerable groups" form={chosen.length ? form : undefined} name={groupListKey}>
        <div className={styles.chips}>
          {options.map((group) => (
            <button
              key={group.id}
              className={styles.chip}
              aria-pressed={chosen.includes(group.id)}
              onClick={() => toggle(group.id)}
            >
              {chosen.includes(group.id) ? "✓" : "+"} {group.label}
            </button>
          ))}
        </div>
        <div className={styles.row}>
          <input
            className={styles.grow}
            aria-label="Your own group"
            placeholder="Add your own group, e.g. Outdoor market traders"
            value={ownGroup}
            onChange={(e) => setOwnGroup(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
          />
          <button className="secondary" onClick={add}>
            + Add your own group
          </button>
        </div>
        <span className={styles.sr} role="status">
          {message}
        </span>
        <p className="muted">These groups are used again in Climate impacts (C) and Priority risks (E).</p>
      </ContextCard>
      <ContextCard title="About each group" form={chosen.length ? form : undefined} name={groupListKey}>
        <div className={`${styles.table} ${styles.groupTable}`}>
          <table>
            <thead>
              <tr>
                <th>Group</th>
                <th>Who they are and why they are vulnerable</th>
                <th>Size</th>
                <th>Where they live</th>
              </tr>
            </thead>
            <tbody>
              {chosen.length ? (
                chosen.map((id) => {
                  const label = groupName(form, id),
                    key = `a25.${id}`,
                    size = form.value<Figure | null>(`${key}.size`, null);
                  const share = size?.unit?.startsWith("share");
                  const unit = size?.unit || "people";
                  const sizeValue =
                    share && size?.value !== "" && Number.isFinite(Number(size?.value))
                      ? Number((Number(size?.value) * 100).toFixed(8))
                      : (size?.value ?? "");
                  return (
                    <tr key={id}>
                      <td>
                        <b>{label}</b>
                      </td>
                      <td>
                        <TextAnswer
                          form={form}
                          name={`${key}.description`}
                          label={`Who ${label} are`}
                          rows={2}
                          placeholder="Who they are and why they are vulnerable"
                        />
                        <SourceLink
                          form={form}
                          name={`${key}.description`}
                          hint="social vulnerability data or community input"
                        />
                      </td>
                      <td>
                        <input
                          aria-label={`Size of ${label}`}
                          placeholder="Size (if known)"
                          inputMode="decimal"
                          value={sizeValue}
                          onChange={(e) => {
                            const value = e.target.value;
                            form.set(`${key}.size`, {
                              ...(size ?? {}),
                              unit,
                              value:
                                share && value.trim() && Number.isFinite(Number(value))
                                  ? Number(value) / 100
                                  : value,
                            });
                          }}
                        />
                        <select
                          aria-label={`Size unit for ${label}`}
                          value={unit}
                          onChange={(event) =>
                            form.set(`${key}.size`, { unit: event.target.value, value: "" })
                          }
                        >
                          <option value="people">People</option>
                          <option value="share of residents">% of residents</option>
                          <option value="share of workers">% of workers</option>
                        </select>
                        <SourceLink form={form} name={`${key}.size`} />
                      </td>
                      <td>
                        <TextAnswer
                          form={form}
                          name={`${key}.location`}
                          label={`Where ${label} live`}
                          rows={2}
                          placeholder="Where they live"
                        />
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={4} className="muted">
                    Choose groups above. Each one you choose gets a row here to describe who they are, their
                    size and where they live.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </ContextCard>
      <SupportingText
        form={form}
        name={`a25.${CONTEXT_AREA}.groups_vs_risk_areas`}
        title="Where vulnerable groups live vs high-risk areas"
        placeholder="Where do vulnerable groups live, compared with the areas most at risk?"
        hint="a social vulnerability index or the risk maps in the climate action plan"
      />
    </>
  );
}
