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
} from "@domain/context-model";
import type { AssessmentForm } from "@domain/workflow";

import styles from "./context.module.css";
import { ContextCard, SupportingText, TextAnswer } from "./fields";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "context");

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
      setMessage(translate("is-selected", { label: existing.label }));
      setOwnGroup("");
      return;
    }
    const id = customGroupId(
      label,
      options.map((option) => option.id),
    );
    form.set(customKey, [...custom, { id, label }]);
    form.set(groupListKey, [...chosen, id]);
    setMessage(translate("added", { label }));
    setOwnGroup("");
  }
  return (
    <>
      <StepHeading
        title={translate("a2-5-vulnerable-groups-and-communities")}
        lead={translate("people-and-communities-more-likely-to-be-harmed")}
      />
      <ContextCard title={translate("vulnerable-groups")} form={chosen.length ? form : undefined} name={groupListKey}>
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
            aria-label={translate("your-own-group")}
            placeholder={translate("add-your-own-group-e-g-outdoor-market")}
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
            {translate("add-your-own-group")}
          </button>
        </div>
        <span className={styles.sr} role="status">
          {message}
        </span>
        <p className="muted">{translate("these-groups-are-used-again-in-climate-impacts")}</p>
      </ContextCard>
      <ContextCard title={translate("about-each-group")} form={chosen.length ? form : undefined} name={groupListKey}>
        <div className={`${styles.table} ${styles.groupTable}`}>
          <table>
            <thead>
              <tr>
                <th>{translate("group")}</th>
                <th>{translate("who-they-are-and-why-they-are-vulnerable")}</th>
                <th>{translate("size")}</th>
                <th>{translate("where-they-live")}</th>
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
                          label={translate("who-are", { label })}
                          rows={2}
                          placeholder={translate("who-they-are-and-why-they-are-vulnerable")}
                        />
                        <SourceLink
                          form={form}
                          name={`${key}.description`}
                          hint={translate("social-vulnerability-data-or-community-input")}
                        />
                      </td>
                      <td>
                        <input
                          aria-label={translate("size-of", { label })}
                          placeholder={translate("size-if-known")}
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
                          aria-label={translate("size-unit-for", { label })}
                          value={unit}
                          onChange={(event) =>
                            form.set(`${key}.size`, { unit: event.target.value, value: "" })
                          }
                        >
                          <option value="people">{translate("people")}</option>
                          <option value="share of residents">{translate("of-residents")}</option>
                          <option value="share of workers">{translate("of-workers")}</option>
                        </select>
                        <SourceLink form={form} name={`${key}.size`} />
                      </td>
                      <td>
                        <TextAnswer
                          form={form}
                          name={`${key}.location`}
                          label={translate("where-live", { label })}
                          rows={2}
                          placeholder={translate("where-they-live")}
                        />
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={4} className="muted">
                    {translate("choose-groups-above-each-one-you-choose-gets")}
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
        title={translate("where-vulnerable-groups-live-vs-high-risk-areas")}
        placeholder={translate("where-do-vulnerable-groups-live-compared-with-the")}
        hint={translate("a-social-vulnerability-index-or-the-risk-maps")}
      />
    </>
  );
}
