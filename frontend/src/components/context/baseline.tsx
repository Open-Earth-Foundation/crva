import { useEffect, useRef, useState } from "react";

import { SourceLink, StepHeading } from "@/components/assessment/fields";
import { crvaClient } from "@/api/client";
import type { components } from "@contracts/crva";
import { CONTEXT_AREA, RIVERTON_BOUNDARY, RIVERTON_TEAM, type TeamMember } from "@domain/context-model";
import { termsKey, type AssessmentForm } from "@domain/workflow";

import styles from "./context.module.css";
import { ContextCard, GivenSource, TextAnswer } from "./fields";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "context");

type Mapping = components["schemas"]["TermMapping"];

export function Baseline({ form }: { form: AssessmentForm }) {
  const teamKey = `a1.${CONTEXT_AREA}.team`;
  const team = form.value<TeamMember[]>(teamKey, RIVERTON_TEAM);
  function updateMember(index: number, patch: Partial<TeamMember>) {
    form.set(
      teamKey,
      team.map((member, i) => (i === index ? { ...member, ...patch } : member)),
    );
  }
  return (
    <>
      <StepHeading title={translate("a1-baseline-information")} />
      <div className={styles.pair}>
        <ContextCard
          title={translate("assessment-area")}
          status={
            <span className="tag" data-tone="good">
              {translate("confirmed")}
            </span>
          }
        >
          <div className={styles.map}>{translate("map-city-boundary")}</div>
          <GivenSource>{translate("municipal-boundary-shapefile")}</GivenSource>
          <p className="muted">
            {translate("if-the-assessment-covers-more-than-the-official")}
          </p>
        </ContextCard>
        <ContextCard title={translate("area-description")} form={form} name={`a1.${CONTEXT_AREA}.description`}>
          <TextAnswer
            form={form}
            name={`a1.${CONTEXT_AREA}.description`}
            label={translate("area-description")}
            rows={4}
            fallback={RIVERTON_BOUNDARY}
            placeholder={translate("describe-the-assessment-area")}
          />
          <SourceLink form={form} name={`a1.${CONTEXT_AREA}.description`} hint={translate("city-boundary")} />
        </ContextCard>
      </div>
      <TermsEditor form={form} />
      <ContextCard
        title={translate("crva-team")}
        status={
          <span className="tag" data-tone="good">
            {translate("confirmed")}
          </span>
        }
      >
        <div className={styles.table}>
          <table>
            <thead>
              <tr>
                <th>{translate("name")}</th>
                <th>{translate("occupation")}</th>
                <th>{translate("role")}</th>
                <th>
                  <span className={styles.sr}>{translate("actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {team.map((member, i) => (
                <tr key={member.id}>
                  <td>
                    {i === 0 ? (
                      member.name
                    ) : (
                      <input
                        aria-label={translate("team-member-name", { value1: i + 1 })}
                        placeholder={translate("name")}
                        value={member.name}
                        onChange={(e) => updateMember(i, { name: e.target.value })}
                      />
                    )}
                  </td>
                  <td>
                    {i === 0 ? (
                      member.occupation
                    ) : (
                      <input
                        aria-label={translate("team-member-occupation", { value1: i + 1 })}
                        placeholder={translate("occupation")}
                        value={member.occupation}
                        onChange={(e) => updateMember(i, { occupation: e.target.value })}
                      />
                    )}
                  </td>
                  <td>
                    {i === 0 ? (
                      member.role
                    ) : (
                      <select
                        aria-label={translate("team-member-role", { value1: i + 1 })}
                        value={member.role}
                        onChange={(e) => updateMember(i, { role: e.target.value })}
                      >
                        {["Member", "Editor", "Admin"].map((role) => (
                          <option key={role} value={role}>{translate(role.toLowerCase())}</option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td>
                    {i > 0 && (
                      <button
                        className="secondary"
                        onClick={() =>
                          form.set(
                            teamKey,
                            team.filter((_, n) => n !== i),
                          )
                        }
                        aria-label={translate("remove-team-member", { value1: i + 1 })}
                      >
                        {translate("remove")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <button
            className="secondary"
            onClick={() =>
              form.set(teamKey, [
                ...team,
                { id: crypto.randomUUID(), name: "", occupation: "", role: "Member" },
              ])
            }
          >
            {translate("add-team-member")}
          </button>
        </div>
      </ContextCard>
      <ContextCard title={translate("monitoring-and-reporting-team")}>
        <div className={styles.row} role="radiogroup" aria-label={translate("monitoring-and-reporting-team")}>
          {[
            ["same", translate("same-as-crva-team")],
            ["other", translate("a-different-team")],
            ["tbd", translate("to-be-defined")],
          ].map(([value, label]) => (
            <label key={value} className={styles.radio}>
              <input
                type="radio"
                name="monitoring-team"
                value={value}
                checked={form.value(`a1.${CONTEXT_AREA}.monitoring_team`, "same") === value}
                onChange={() => form.set(`a1.${CONTEXT_AREA}.monitoring_team`, value)}
              />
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
  useEffect(() => {
    latestTerms.current = form.terms;
  }, [form.terms]);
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
        i === index
          ? { ...mapping, ipccTerm: ipccTerm || null, status: ipccTerm ? "ok" : "choose" }
          : mapping,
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
        {
          term: text,
          ipccTerm: null,
          kind: "riskConcept",
          status: "choose",
          where: { documentId: null, page: null },
        },
      ],
    });
    setTerm("");
  }
  async function scan() {
    setScanning(true);
    setError("");
    try {
      const { data, error: responseError } = await crvaClient(form.cityId).POST("/terms/map", {
        body: { crvaId: form.crva.id },
      });
      if (responseError || !data) throw new Error("scan");
      const current = latestTerms.current;
      const existing = new Set(current.mappings.map((mapping) => mapping.term.toLowerCase()));
      const added = data.filter((mapping) => {
        const key = mapping.term.toLowerCase();
        if (existing.has(key)) return false;
        existing.add(key);
        return true;
      });
      updateTerms({
        confirmed: current.confirmed && added.length === 0,
        mappings: [...current.mappings, ...added],
      });
      form.set(`a1.${CONTEXT_AREA}.terms_scanned`, true);
    } catch {
      setError(translate("couldnt-scan-the-documents-try-again-or-add"));
    } finally {
      setScanning(false);
    }
  }
  function sourceName(mapping: Mapping) {
    const runtime = mapping.where as Mapping["where"] & { source?: string };
    return (
      form.documents.find((document) => document.documentId === mapping.where.documentId)?.details?.title ||
      runtime.source ||
      (mapping.term === "Threat level" ? translate("climate-action-plan-2020") : translate("added-by-you"))
    );
  }
  return (
    <ContextCard
      title={translate("conversion-to-ipcc-terminology")}
      status={
        <span className="tag" data-tone={form.terms.confirmed ? "good" : undefined}>
          {form.terms.confirmed ? translate("confirmed") : translate("review-and-confirm")}
        </span>
      }
    >
      <p className="muted">
        {translate("terms-must-be-consistent-with-ipcc-ar6-and")}
        {manual &&
          translate("add-terms-your-documents-use-or-scan-them")}
      </p>
      {manual && (
        <div className={styles.row}>
          <input
            className={styles.grow}
            aria-label={translate("add-a-term")}
            placeholder={translate("add-a-term-your-documents-use")}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
          />
          <button className="secondary" onClick={add}>
            {translate("add-term")}
          </button>
          <button className="secondary" onClick={() => void scan()} disabled={scanning}>
            {scanning ? translate("scanning") : translate("scan-my-documents-for-terms")}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {manual && mappings.length > 0 && (
        <p className={styles.small}>
          <b>{scanned ? translate("found-in-your-sources") : translate("terms-you-added")}</b>
          {scanned && (
            <span className="muted">
              {" "}
              · {mappings.length} {translate("terms-found")} {mappings.filter((item) => !item.ipccTerm).length} {translate("need-your-choice")}
            </span>
          )}
        </p>
      )}
      {mappings.length > 0 && (
        <div className={styles.table}>
          <table>
            <thead>
              <tr>
                <th>{manual ? translate("term-in-your-sources") : translate("your-term")}</th>
                <th>{manual ? translate("where-it-appears") : translate("document-name")}</th>
                {!manual && <th>{translate("page")}</th>}
                <th>{translate("ipcc-term")}</th>
                {manual && <th>{translate("status")}</th>}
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
                    <select
                      aria-label={translate("ipcc-term-for", { term: mapping.term })}
                      value={mapping.ipccTerm ?? ""}
                      onChange={(e) => change(index, e.target.value)}
                    >
                      <option value="">
                        {mapping.choices?.length
                          ? translate("choose", { value1: mapping.choices.map((choice) => options.find((option) => option.id === choice)?.label ?? choice).join(" or ") })
                          : translate("choose-an-ipcc-term")}
                      </option>
                      {options.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  {manual && (
                    <td>
                      {mapping.ipccTerm ? (
                        <span className="muted">
                          {form.terms.confirmed ? translate("confirmed") : translate("matched-review-and-confirm")}
                        </span>
                      ) : (
                        <span className={styles.warning}>{translate("needs-your-choice")}</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!manual && <SourceLink form={form} name={termsKey} />}
      {manual && mappings.length > 0 && (
        <p className="muted">
          {translate("matches-come-from-the-crva-terms-dictionary-built")}
        </p>
      )}
      <label className={styles.radio}>
        <input
          type="checkbox"
          checked={form.terms.confirmed}
          disabled={mappings.some((mapping) => !mapping.ipccTerm)}
          onChange={(event) => updateTerms({ mappings, confirmed: event.target.checked })}
        />
        {translate("i-confirm-the-terms-in-these-documents-are")}
      </label>
    </ContextCard>
  );
}
