import { Button, Table, TextField } from "@open-earth-foundation/gds-react";
import { useState } from "react";

import { SourceLink, StepHeading } from "@/components/assessment/fields";
import { contextGroups, customGroupId, groupListKey, groupName, type CustomGroup, type Figure } from "@domain/context-model";
import { areaKey, type AssessmentForm } from "@domain/workflow";

import { FieldLabel } from "@/components/gds-helpers";
import { NumberField, parseNumber } from "@/components/number-field";
import styles from "./context.module.css";
import { ContextCard, SupportingText, TextAnswer } from "./fields";
import { useTranslation } from "react-i18next";

/** Shares are saved as 0.125 and shown as 12.5. */
function percentToShare(text: string) {
  const value = parseNumber(text);
  return typeof value === "number" ? Number((value / 100).toFixed(10)) : value;
}

function shareToPercent(value: string | number) {
  const share = parseNumber(String(value));
  return typeof share === "number" ? Number((share * 100).toFixed(8)) : share;
}

export function VulnerableGroups({ form }: { form: AssessmentForm }) {
  const { t } = useTranslation("context");
  const [ownGroup, setOwnGroup] = useState("");
  const [message, setMessage] = useState("");
  const listKey = groupListKey(form), customKey = areaKey(form, "a25", "custom_groups");
  const custom = form.value<CustomGroup[]>(customKey, []);
  const options = [...form.taxonomy.groupOptions, ...custom];
  const chosen = contextGroups(form);
  function toggle(id: string) {
    form.set(listKey, chosen.includes(id) ? chosen.filter((group) => group !== id) : [...chosen, id]);
  }
  function add() {
    const label = ownGroup.trim();
    if (!label) return;
    const existing = options.find((option) => option.label.toLocaleLowerCase() === label.toLocaleLowerCase());
    const id = existing?.id ?? customGroupId(label);
    if (!existing) form.set(customKey, [...custom, { id, label }]);
    if (!chosen.includes(id)) form.set(listKey, [...chosen, id]);
    setMessage(existing ? t("is-selected", { label: existing.label }) : t("added", { label }));
    setOwnGroup("");
  }
  return (
    <>
      <StepHeading title={t("a2-5-vulnerable-groups-and-communities")} lead={t("people-and-communities-more-likely-to-be-harmed")} />
      <ContextCard title={t("vulnerable-groups")} form={chosen.length ? form : undefined} name={listKey}>
        <div className={styles.chips}>
          {options.map((group) => (
            <Button key={group.id} variant={chosen.includes(group.id) ? "primary" : "secondary"} size="sm" aria-pressed={chosen.includes(group.id)} onClick={() => toggle(group.id)}>
              {chosen.includes(group.id) ? "✓" : "+"} {group.label}
            </Button>
          ))}
        </div>
        <form className={styles.row} onSubmit={event => { event.preventDefault(); add(); }}>
          <TextField className={styles.grow} label={<FieldLabel accessible={t("your-own-group")} />} placeholder={t("add-your-own-group-e-g-outdoor-market")}
            value={ownGroup} onChange={(e) => setOwnGroup(e.target.value)} />
          <Button variant="secondary" type="submit">{t("add-your-own-group")}</Button>
        </form>
        <span className={styles.sr} role="status">{message}</span>
        <p className="muted">{t("these-groups-are-used-again-in-climate-impacts")}</p>
      </ContextCard>
      <ContextCard title={t("about-each-group")} form={chosen.length ? form : undefined} name={listKey}>
        <div className={`${styles.table} ${styles.groupTable}`}>
          <Table.Root>
            <Table.Head>
              <Table.Row>
                <Table.HeaderCell>{t("group")}</Table.HeaderCell>
                <Table.HeaderCell>{t("who-they-are-and-why-they-are-vulnerable")}</Table.HeaderCell>
                <Table.HeaderCell>{t("size")}</Table.HeaderCell>
                <Table.HeaderCell>{t("where-they-live")}</Table.HeaderCell>
              </Table.Row>
            </Table.Head>
            <Table.Body>
              {chosen.length ? (
                chosen.map((id) => {
                  const label = groupName(form, id), key = `a25.${id}`, size = form.value<Figure | null>(`${key}.size`, null);
                  const share = size?.unit?.startsWith("share");
                  const unit = size?.unit || "people";
                  return (
                    <Table.Row key={id}>
                      <Table.Cell><b>{label}</b></Table.Cell>
                      <Table.Cell>
                        <TextAnswer form={form} name={`${key}.description`} label={t("who-are", { label })} rows={2}
                          placeholder={t("who-they-are-and-why-they-are-vulnerable")} />
                        <SourceLink form={form} name={`${key}.description`} hint={t("social-vulnerability-data-or-community-input")} />
                      </Table.Cell>
                      <Table.Cell>
                        <NumberField key={unit} inputMode="decimal" label={<FieldLabel accessible={t("size-of", { label })} />} placeholder={t("size-if-known")}
                          value={size?.value ?? ""} parse={share ? percentToShare : String} format={share ? shareToPercent : undefined}
                          onValueChange={(value) => form.set(`${key}.size`, { ...(size ?? {}), unit, value })} />
                        <select aria-label={t("size-unit-for", { label })} value={unit}
                          onChange={(event) => form.set(`${key}.size`, { unit: event.target.value, value: "" }) }>
                          <option value="people">{t("people")}</option>
                          <option value="share of residents">{t("of-residents")}</option>
                          <option value="share of workers">{t("of-workers")}</option>
                        </select>
                        <SourceLink form={form} name={`${key}.size`} />
                      </Table.Cell>
                      <Table.Cell>
                        <TextAnswer form={form} name={`${key}.location`} label={t("where-live", { label })} rows={2}
                          placeholder={t("where-they-live")} />
                      </Table.Cell>
                    </Table.Row>
                  );
                })
              ) : (<Table.Empty colSpan={4}>{t("choose-groups-above-each-one-you-choose-gets")}</Table.Empty>)}
            </Table.Body>
          </Table.Root>
        </div>
      </ContextCard>
      <SupportingText form={form} name={areaKey(form, "a25", "groups_vs_risk_areas")}
        title={t("where-vulnerable-groups-live-vs-high-risk-areas")}
        placeholder={t("where-do-vulnerable-groups-live-compared-with-the")}
        hint={t("a-social-vulnerability-index-or-the-risk-maps")} />
    </>
  );
}
