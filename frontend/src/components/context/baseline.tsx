import { useEffect, useRef, useState } from "react";

import { SourceLink, StepHeading } from "@/components/assessment/fields";
import { crvaClient } from "@/api/client";
import type { components } from "@contracts/crva";
import { CONTEXT_AREA, RIVERTON_BOUNDARY, RIVERTON_TEAM, type TeamMember } from "@domain/context-model";
import { termsKey, type AssessmentForm } from "@domain/workflow";

import styles from "./context.module.css";
import { ContextCard, GivenSource, TextAnswer } from "./fields";
import { i18n } from "@/i18n";

const t = i18n.getFixedT(null, "context");

type Mapping = components["schemas"]["TermMapping"];

export function Baseline({ form }: { form: AssessmentForm }) {
  const teamKey = `a1.${CONTEXT_AREA}.team`;
  const team = form.value<TeamMember[]>(teamKey, RIVERTON_TEAM);
  function updateMember(index: number, patch: Partial<TeamMember>) {
    form.set(teamKey, team.map((member, i) => (i === index ? { ...member, ...patch } : member)));
  }
  return (
    <>
      <StepHeading title={t("a1-baseline-information")} />
      <div className={styles.pair}>
        <ContextCard title={t("assessment-area")} status={<span className="tag" data-tone="good">{t("confirmed")}</span>}>
          <div className={styles.map}>{t("map-city-boundary")}</div>
          <GivenSource>{t("municipal-boundary-shapefile")}</GivenSource>
          <p className="muted">{t("if-the-assessment-covers-more-than-the-official")}</p>
        </ContextCard>
        <ContextCard title={t("area-description")} form={form} name={`a1.${CONTEXT_AREA}.description`}>
          <TextAnswer form={form} name={`a1.${CONTEXT_AREA}.description`} label={t("area-description")} rows={4}
            fallback={RIVERTON_BOUNDARY} placeholder={t("describe-the-assessment-area")} />
          <SourceLink form={form} name={`a1.${CONTEXT_AREA}.description`} hint={t("city-boundary")} />
        </ContextCard>
      </div>
      <TermsEditor form={form} />
      <ContextCard title={t("crva-team")} status={<span className="tag" data-tone="good">{t("confirmed")}</span>}>
        <div className={styles.table}>
          <table>
            <thead>
              <tr>
                <th>{t("name")}</th>
                <th>{t("occupation")}</th>
                <th>{t("role")}</th>
                <th><span className={styles.sr}>{t("actions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {team.map((member, i) => (
                <tr key={member.id}>
                  <td>
                    {i === 0 ? (member.name) : (
                      <input aria-label={t("team-member-name", { value1: i + 1 })} placeholder={t("name")} value={member.name}
                        onChange={(e) => updateMember(i, { name: e.target.value })} />
                    )}
                  </td>
                  <td>
                    {i === 0 ? (member.occupation) : (
                      <input aria-label={t("team-member-occupation", { value1: i + 1 })} placeholder={t("occupation")} value={member.occupation}
                        onChange={(e) => updateMember(i, { occupation: e.target.value })} />
                    )}
                  </td>
                  <td>
                    {i === 0 ? (member.role) : (
                      <select aria-label={t("team-member-role", { value1: i + 1 })} value={member.role}
                        onChange={(e) => updateMember(i, { role: e.target.value })}>
                        {["Member", "Editor", "Admin"].map((role) => (<option key={role} value={role}>{t(role.toLowerCase())}</option>))}
                      </select>
                    )}
                  </td>
                  <td>
                    {i > 0 && (
                      <button className="secondary" onClick={() => form.set(teamKey, team.filter((_, n) => n !== i)) }
                        aria-label={t("remove-team-member", { value1: i + 1 })}>
                        {t("remove")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <button className="secondary"
            onClick={() => form.set(teamKey, [...team, { id: crypto.randomUUID(), name: "", occupation: "", role: "Member" }]) }
          >
            {t("add-team-member")}
          </button>
        </div>
      </ContextCard>
      <ContextCard title={t("monitoring-and-reporting-team")}>
        <div className={styles.row} role="radiogroup" aria-label={t("monitoring-and-reporting-team")}>
          {[["same", t("same-as-crva-team")], ["other", t("a-different-team")], ["tbd", t("to-be-defined")]].map(([value, label]) => (
            <label key={value} className={styles.radio}>
              <input type="radio" name="monitoring-team" value={value}
                checked={form.value(`a1.${CONTEXT_AREA}.monitoring_team`, "same") === value}
                onChange={() => form.set(`a1.${CONTEXT_AREA}.monitoring_team`, value)} />
              {label}
            </label>
          ))}
        </div>
      </ContextCard>
    </>
  );
}

function TermsEditor({ form }: { form: AssessmentForm }) {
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
  const scanned = form.value(`a1.${CONTEXT_AREA}.terms_scanned`, false);
  const options = form.taxonomy.ipccTerms;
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
    updateTerms({
      confirmed: false,
      mappings: [
        ...mappings,
        { term: text, ipccTerm: null, kind: "riskConcept", status: "choose", where: { documentId: null, page: null } },
      ],
    });
    setTerm("");
  }
  async function scan() {
    setScanning(true);
    setError("");
    try {
      const { data, error: responseError } = await crvaClient(form.cityId).POST("/terms/map", { body: { crvaId: form.crva.id } });
      if (responseError || !data) throw new Error("scan");
      const current = latestTerms.current;
      const existing = new Set(current.mappings.map((mapping) => mapping.term.toLowerCase()));
      const added = data.filter((mapping) => {
        const key = mapping.term.toLowerCase();
        if (existing.has(key)) return false;
        existing.add(key);
        return true;
      });
      updateTerms({ confirmed: current.confirmed && added.length === 0, mappings: [...current.mappings, ...added] });
      form.set(`a1.${CONTEXT_AREA}.terms_scanned`, true);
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
      (mapping.term === "Threat level" ? t("climate-action-plan-2020") : t("added-by-you"))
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
        <div className={styles.row}>
          <input className={styles.grow} aria-label={t("add-a-term")} placeholder={t("add-a-term-your-documents-use")} value={term}
            onChange={(e) => setTerm(e.target.value)} onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              } }} />
          <button className="secondary" onClick={add}>{t("add-term")}</button>
          <button className="secondary" onClick={() => void scan()} disabled={scanning}>
            {scanning ? t("scanning") : t("scan-my-documents-for-terms")}
          </button>
        </div>
      )}
      {error && (<p role="alert" className={styles.error}>{error}</p>)}
      {manual && mappings.length > 0 && (
        <p className={styles.small}>
          <b>{scanned ? t("found-in-your-sources") : t("terms-you-added")}</b>
          {scanned && (
            <span className="muted">
              {" "}
              · {mappings.length} {t("terms-found")} {mappings.filter((item) => !item.ipccTerm).length} {t("need-your-choice")}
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
                  {manual && (
                    <td>
                      {mapping.ipccTerm ? (
                        <span className="muted">{form.terms.confirmed ? t("confirmed") : t("matched-review-and-confirm")}</span>
                      ) : (<span className={styles.warning}>{t("needs-your-choice")}</span>)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!manual && <SourceLink form={form} name={termsKey} />}
      {manual && mappings.length > 0 && (<p className="muted">{t("matches-come-from-the-crva-terms-dictionary-built")}</p>)}
      <label className={styles.radio}>
        <input type="checkbox" checked={form.terms.confirmed} disabled={mappings.some((mapping) => !mapping.ipccTerm)}
          onChange={(event) => updateTerms({ mappings, confirmed: event.target.checked })} />
        {t("i-confirm-the-terms-in-these-documents-are")}
      </label>
    </ContextCard>
  );
}
