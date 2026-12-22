import { useEffect, useRef, useState } from "react";

import { SourceLink, StepHeading } from "@/components/assessment/fields";
import { crvaClient, result } from "@/api/client";
import type { components } from "@contracts/crva";
import { newRecordId, type TeamMember } from "@domain/context-model";
import { providedLabel } from "@domain/sources";
import { areaKey, termsKey, type AssessmentForm } from "@domain/workflow";

import styles from "./context.module.css";
import { ContextCard, GivenSource, TextAnswer } from "./fields";
import { useTranslation } from "react-i18next";

type Mapping = components["schemas"]["TermMapping"];

export function Baseline({ form }: { form: AssessmentForm }) {
  const { t } = useTranslation("context");
  const teamKey = areaKey(form, "a1", "team"), monitoringKey = areaKey(form, "a1", "monitoring_team");
  const areaDescriptionKey = areaKey(form, "a1", "description");
  const team = form.value<TeamMember[]>(teamKey, []);
  const { boundary } = form.city, boundarySource = providedLabel(form, 1);
  function updateMember(index: number, patch: Partial<TeamMember>) {
    form.set(teamKey, team.map((member, i) => (i === index ? { ...member, ...patch } : member)));
  }
  function fillOfficialArea() {
    form.set(areaDescriptionKey, boundary);
    if (boundarySource) form.setSource(areaDescriptionKey, "provided:1");
  }
  return (
    <>
      <StepHeading title={t("a1-baseline-information")} />
      <div className={styles.pair}>
        <ContextCard title={t("assessment-area")} status={boundarySource && <span className="tag">{t("provided-by-oef")}</span>}>
          {boundarySource ? (
            <><div className={styles.map}>{t("map-city-boundary")}</div><GivenSource>{boundarySource}</GivenSource></>
          ) : (<p className="notice">{t("no-city-boundary-provided")}</p>)}
          <p className="muted">{t("if-the-assessment-covers-more-than-the-official")}</p>
        </ContextCard>
        <ContextCard title={t("area-description")} form={form} name={areaDescriptionKey} sourceHint={t("city-boundary")}>
          <TextAnswer form={form} name={areaDescriptionKey} label={t("area-description")} rows={4}
            placeholder={t("describe-the-assessment-area")} />
          {boundary && !form.value(areaDescriptionKey, "") && (
            <div>
              <p className="muted">{boundary}</p>
              <button className="secondary" onClick={fillOfficialArea}>{t("use-the-official-description")}</button>
            </div>
          )}
        </ContextCard>
      </div>
      <TermsEditor form={form} />
      <ContextCard title={t("crva-team")} status={team.length > 0 && form.answers[teamKey]?.confirmed && <span className="tag" data-tone="good">{t("confirmed")}</span>}>
        <div className={styles.table}>
          <table>
            <thead>
              <tr>
                {["name", "occupation", "role"].map(field => <th key={field}>{t(field)}</th>)}
                <th><span className={styles.sr}>{t("actions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {team.map((member, i) => (
                <tr key={member.id}>
                  {(["name", "occupation"] as const).map(field => (
                    <td key={field}>
                      <input aria-label={t(`team-member-${field}`, { value1: i + 1 })} placeholder={t(field)} value={member[field]}
                        onChange={e => updateMember(i, { [field]: e.target.value })} />
                    </td>
                  ))}
                  <td>
                    <select aria-label={t("team-member-role", { value1: i + 1 })} value={member.role}
                      onChange={(e) => updateMember(i, { role: e.target.value })}>
                      {["Member", "Editor", "Admin"].map((role) => (<option key={role} value={role}>{t(role.toLowerCase())}</option>))}
                    </select>
                  </td>
                  <td>
                    <button className="secondary" onClick={() => form.set(teamKey, team.filter((_, n) => n !== i)) }
                      aria-label={t("remove-team-member", { value1: i + 1 })}>
                      {t("remove")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <button className="secondary" onClick={() => form.set(teamKey, [
            ...team, { id: newRecordId("member"), name: "", occupation: "", role: "Member" },
          ])}>
            {t("add-team-member")}
          </button>
        </div>
      </ContextCard>
      <ContextCard title={t("monitoring-and-reporting-team")}>
        <div className={styles.row} role="radiogroup" aria-label={t("monitoring-and-reporting-team")}>
          {[["same", t("same-as-crva-team")], ["other", t("a-different-team")], ["tbd", t("to-be-defined")]].map(([value, label]) => (
            <label key={value} className={styles.radio}>
              <input type="radio" name="monitoring-team" value={value}
                checked={form.value(monitoringKey, "same") === value}
                onChange={() => form.set(monitoringKey, value)} />
              {label}
            </label>
          ))}
        </div>
      </ContextCard>
    </>
  );
}

function TermsEditor({ form }: { form: AssessmentForm }) {
  const { t } = useTranslation("context");
  const [term, setTerm] = useState("");
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const mappings = form.terms.mappings;
  const latestTerms = useRef(form.terms);
  useEffect(() => { latestTerms.current = form.terms; }, [form.terms]);
  function updateTerms(terms: typeof form.terms) {
    latestTerms.current = terms;
    form.setTerms(terms);
  }
  const manual = !form.clima;
  const scannedKey = areaKey(form, "a1", "terms_scanned"), scanned = form.value(scannedKey, false);
  const options = form.taxonomy.ipccTerms;
  const unresolved = mappings.filter(item => !item.ipccTerm).length;
  function change(index: number, ipccTerm: string) {
    updateTerms({
      confirmed: false,
      mappings: mappings.map((mapping, i) =>
        i === index ? { ...mapping, ipccTerm: ipccTerm || null, status: ipccTerm ? "ok" : "choose" } : mapping,
      ),
    });
  }
  function add() {
    const text = term.trim();
    if (!text || mappings.some((item) => item.term.toLowerCase() === text.toLowerCase())) return;
    const item: Mapping = { term: text, ipccTerm: null, kind: "riskConcept", status: "choose", where: { documentId: null, page: null } };
    updateTerms({ confirmed: false, mappings: [...mappings, item] });
    setTerm("");
  }
  async function scan() {
    setScanning(true);
    setError("");
    try {
      const data = await result(crvaClient(form.cityId).POST("/terms/map", { body: { crvaId: form.crva.id } }));
      const current = latestTerms.current;
      // Prefer local edits made during the scan.
      const known = new Set(current.mappings.map(item => item.term.toLowerCase()));
      const merged = [...current.mappings];
      for (const item of data) {
        const key = item.term.toLowerCase();
        if (!known.has(key)) merged.push(item);
        known.add(key);
      }
      const confirmed = current.confirmed && merged.length === current.mappings.length;
      updateTerms({ confirmed, mappings: merged });
      form.set(scannedKey, true);
    } catch {
      setError(t("couldnt-scan-the-documents-try-again-or-add"));
    } finally {
      setScanning(false);
    }
  }
  function sourceName(mapping: Mapping) {
    const runtime = mapping.where as Mapping["where"] & { source?: string };
    return (
      form.documents.find((document) => document.documentId === mapping.where.documentId)?.details?.title || runtime.source ||
      t("added-by-you")
    );
  }
  return (
    <ContextCard title={t("conversion-to-ipcc-terminology")} status={
        <span className="tag" data-tone={form.terms.confirmed ? "good" : undefined}>
          {form.terms.confirmed ? t("confirmed") : t("review-and-confirm")}
        </span> }>
      <p className="muted">
        {t("terms-must-be-consistent-with-ipcc-ar6-and")}
        {manual && t("add-terms-your-documents-use-or-scan-them")}
      </p>
      {manual && (
        <form className={styles.row} onSubmit={event => { event.preventDefault(); add(); }}>
          <input className={styles.grow} aria-label={t("add-a-term")} placeholder={t("add-a-term-your-documents-use")} value={term}
            onChange={(e) => setTerm(e.target.value)} />
          <button className="secondary" type="submit">{t("add-term")}</button>
          <button className="secondary" type="button" onClick={() => void scan()} disabled={scanning}>
            {scanning ? t("scanning") : t("scan-my-documents-for-terms")}
          </button>
        </form>
      )}
      {error && (<p role="alert" className={styles.error}>{error}</p>)}
      {manual && mappings.length > 0 && (
        <p className={styles.small}>
          <b>{scanned ? t("found-in-your-sources") : t("terms-you-added")}</b>
          {scanned && (
            <span className="muted">
              {" "}
              · {mappings.length} {t("terms-found")} {unresolved} {t("need-your-choice")}
            </span>
          )}
        </p>
      )}
      {mappings.length > 0 && (
        <div className={styles.table}>
          <table>
            <thead>
              <tr>
                <th>{manual ? t("term-in-your-sources") : t("your-term")}</th>
                <th>{manual ? t("where-it-appears") : t("document-name")}</th>
                {!manual && <th>{t("page")}</th>}
                <th>{t("ipcc-term")}</th>
                {manual && <th>{t("status")}</th>}
              </tr>
            </thead>
            <tbody>
              {mappings.map((mapping, index) => (
                <tr key={mapping.term}>
                  <td>“{mapping.term}”</td>
                  <td className="muted">
                    {manual
                      ? `${sourceName(mapping)}${mapping.where.page ? ` · p. ${mapping.where.page}` : ""}`
                      : `“${sourceName(mapping)}”`}
                  </td>
                  {!manual && <td>{mapping.where.page ?? "—"}</td>}
                  <td>
                    <select aria-label={t("ipcc-term-for", { term: mapping.term })} value={mapping.ipccTerm ?? ""}
                      onChange={(e) => change(index, e.target.value)}>
                      <option value="">
                        {mapping.choices?.length
                          ? t("choose", { value1: mapping.choices.map((choice) => options.find((option) => option.id === choice)?.label ?? choice).join(" or ") })
                          : t("choose-an-ipcc-term")}
                      </option>
                      {options.map((option) => (<option key={option.id} value={option.id}>{option.label}</option>))}
                    </select>
                  </td>
                  {manual && <td className={mapping.ipccTerm ? "muted" : styles.warning}>
                    {!mapping.ipccTerm ? t("needs-your-choice") : form.terms.confirmed ? t("confirmed") : t("matched-review-and-confirm")}
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!manual && <SourceLink form={form} name={termsKey(form)} />}
      {manual && mappings.length > 0 && (<p className="muted">{t("matches-come-from-the-crva-terms-dictionary-built")}</p>)}
      <label className={styles.radio}>
        <input type="checkbox" checked={form.terms.confirmed} disabled={unresolved > 0}
          onChange={(event) => updateTerms({ mappings, confirmed: event.target.checked })} />
        {t("i-confirm-the-terms-in-these-documents-are")}
      </label>
    </ContextCard>
  );
}
