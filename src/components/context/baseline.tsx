import { useEffect, useRef, useState } from "react";

import { SourceLink, StepHeading } from "@/components/assessment/fields";
import { crvaClient } from "@/lib/crva/client";
import type { components } from "@/lib/crva/contract";
import { CONTEXT_AREA, RIVERTON_BOUNDARY, RIVERTON_TEAM, type TeamMember } from "@/lib/crva/context-model";
import { termsKey, type AssessmentForm } from "@/lib/crva/workflow";

import styles from "./context.module.css";
import { ContextCard, GivenSource, TextAnswer } from "./fields";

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
      <StepHeading title="A1 · Baseline information" />
      <div className={styles.pair}>
        <ContextCard
          title="Assessment area"
          status={
            <span className="tag" data-tone="good">
              ✓ Confirmed
            </span>
          }
        >
          <div className={styles.map}>Map · city boundary</div>
          <GivenSource>Municipal boundary shapefile</GivenSource>
          <p className="muted">
            If the assessment covers more than the official city boundary, describe it in the area
            description.
          </p>
        </ContextCard>
        <ContextCard title="Area description" form={form} name={`a1.${CONTEXT_AREA}.description`}>
          <TextAnswer
            form={form}
            name={`a1.${CONTEXT_AREA}.description`}
            label="Area description"
            rows={4}
            fallback={RIVERTON_BOUNDARY}
            placeholder="Describe the assessment area."
          />
          <SourceLink form={form} name={`a1.${CONTEXT_AREA}.description`} hint="City boundary" />
        </ContextCard>
      </div>
      <TermsEditor form={form} />
      <ContextCard
        title="CRVA team"
        status={
          <span className="tag" data-tone="good">
            ✓ Confirmed
          </span>
        }
      >
        <div className={styles.table}>
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Occupation</th>
                <th>Role</th>
                <th>
                  <span className={styles.sr}>Actions</span>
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
                        aria-label={`Team member ${i + 1} name`}
                        placeholder="Name"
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
                        aria-label={`Team member ${i + 1} occupation`}
                        placeholder="Occupation"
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
                        aria-label={`Team member ${i + 1} role`}
                        value={member.role}
                        onChange={(e) => updateMember(i, { role: e.target.value })}
                      >
                        {["Member", "Editor", "Admin"].map((role) => (
                          <option key={role}>{role}</option>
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
                        aria-label={`Remove team member ${i + 1}`}
                      >
                        Remove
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
            + Add team member
          </button>
        </div>
      </ContextCard>
      <ContextCard title="Monitoring and reporting team">
        <div className={styles.row} role="radiogroup" aria-label="Monitoring and reporting team">
          {[
            ["same", "Same as CRVA team"],
            ["other", "A different team"],
            ["tbd", "To be defined"],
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
      setError("Couldn’t scan the documents. Try again, or add a term yourself.");
    } finally {
      setScanning(false);
    }
  }
  function sourceName(mapping: Mapping) {
    const runtime = mapping.where as Mapping["where"] & { source?: string };
    return (
      form.documents.find((document) => document.documentId === mapping.where.documentId)?.details?.title ||
      runtime.source ||
      (mapping.term === "Threat level" ? "Climate Action Plan 2020" : "Added by you")
    );
  }
  return (
    <ContextCard
      title="Conversion to IPCC terminology"
      status={
        <span className="tag" data-tone={form.terms.confirmed ? "good" : undefined}>
          {form.terms.confirmed ? "✓ Confirmed" : "Review and confirm"}
        </span>
      }
    >
      <p className="muted">
        Terms must be consistent with IPCC AR6 and national frameworks.
        {manual &&
          " Add terms your documents use, or scan them for terms in the CRVA terms dictionary. You confirm every match."}
      </p>
      {manual && (
        <div className={styles.row}>
          <input
            className={styles.grow}
            aria-label="Add a term"
            placeholder="Add a term your documents use"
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
            Add term
          </button>
          <button className="secondary" onClick={() => void scan()} disabled={scanning}>
            {scanning ? "Scanning…" : "⌕ Scan my documents for terms"}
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
          <b>{scanned ? "Found in your sources" : "Terms you added"}</b>
          {scanned && (
            <span className="muted">
              {" "}
              · {mappings.length} terms found · {mappings.filter((item) => !item.ipccTerm).length} need your
              choice
            </span>
          )}
        </p>
      )}
      {mappings.length > 0 && (
        <div className={styles.table}>
          <table>
            <thead>
              <tr>
                <th>{manual ? "Term in your sources" : "Your term"}</th>
                <th>{manual ? "Where it appears" : "Document name"}</th>
                {!manual && <th>Page</th>}
                <th>IPCC term</th>
                {manual && <th>Status</th>}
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
                      aria-label={`IPCC term for ${mapping.term}`}
                      value={mapping.ipccTerm ?? ""}
                      onChange={(e) => change(index, e.target.value)}
                    >
                      <option value="">
                        {mapping.choices?.length
                          ? `Choose: ${mapping.choices.map((choice) => options.find((option) => option.id === choice)?.label ?? choice).join(" or ")}`
                          : "Choose an IPCC term"}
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
                          {form.terms.confirmed ? "✓ Confirmed" : "Matched · review and confirm"}
                        </span>
                      ) : (
                        <span className={styles.warning}>Needs your choice</span>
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
          Matches come from the CRVA terms dictionary, built from the Common Taxonomy, in English, Spanish and
          Portuguese. This is a text search, not AI: it only finds words in the dictionary. Words that can
          mean more than one thing are always left for you to choose.
        </p>
      )}
      <label className={styles.radio}>
        <input
          type="checkbox"
          checked={form.terms.confirmed}
          disabled={mappings.some((mapping) => !mapping.ipccTerm)}
          onChange={(event) => updateTerms({ mappings, confirmed: event.target.checked })}
        />
        I confirm the terms in these documents are consistent with IPCC AR6 and the national framework
      </label>
    </ContextCard>
  );
}
