import { useState } from "react";
import styles from "./guide.module.css";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "assessment");

export const questions = [
  [
    translate("how-do-i-pick-a-level"),
    translate("use-the-scale-beside-the-question-compare-the"),
  ],
  [
    translate("what-counts-as-an-approved-source"),
    translate("your-city-boundary-and-census-are-provided-check"),
  ],
  [
    translate("can-i-leave-a-field-empty"),
    translate("you-can-generate-and-export-a-draft-with"),
  ],
  [
    translate("what-is-the-crva-common-taxonomy"),
    translate("a-shared-list-of-hazards-sectors-and-groups"),
  ],
  [
    translate("how-many-factors-or-risks-do-i-need"),
    translate("include-at-least-four-factors-that-help-and"),
  ],
  [
    translate("who-can-see-my-answers"),
    translate("this-preview-uses-a-development-service-use-fictional"),
  ],
];

export function Help() {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(false);
  const query = search.trim().toLocaleLowerCase();
  const filtered = questions.filter((pair) => pair.join(" ").toLocaleLowerCase().includes(query));
  return (
    <aside aria-label={translate("help-section")} className={styles.guide} data-expanded={expanded}>
      <button className={styles.toggle} type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {translate("help-section")}<span aria-hidden>{expanded ? "−" : "+"}</span>
      </button>
      <strong>{translate("help-section")}</strong>
      <input
        type="search"
        aria-label={translate("search-help-section")}
        placeholder={translate("search-help-section")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <p>{translate("answers-to-common-questions-about-this-step-guidance")}</p>
      {filtered.map(([title, answer]) => (
        <details key={title}>
          <summary>{title}</summary>
          <p>{answer}</p>
        </details>
      ))}
      {!filtered.length && <p>{translate("no-matching-questions")}</p>}
    </aside>
  );
}
