import { useState } from "react";
import styles from "./guide.module.css";
import { i18n } from "@/i18n";

const t = i18n.getFixedT(null, "assessment");

export const questions = [
  [t("how-do-i-pick-a-level"), t("use-the-scale-beside-the-question-compare-the")],
  [t("what-counts-as-an-approved-source"), t("your-city-boundary-and-census-are-provided-check")],
  [t("can-i-leave-a-field-empty"), t("you-can-generate-and-export-a-draft-with")],
  [t("what-is-the-crva-common-taxonomy"), t("a-shared-list-of-hazards-sectors-and-groups")],
  [t("how-many-factors-or-risks-do-i-need"), t("include-at-least-four-factors-that-help-and")],
  [t("who-can-see-my-answers"), t("this-preview-uses-a-development-service-use-fictional")],
];

export function Help() {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(false);
  const query = search.trim().toLocaleLowerCase();
  const filtered = questions.filter((pair) => pair.join(" ").toLocaleLowerCase().includes(query));
  return (
    <aside aria-label={t("help-section")} className={styles.guide} data-expanded={expanded}>
      <button className={styles.toggle} type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {t("help-section")}<span aria-hidden>{expanded ? "−" : "+"}</span>
      </button>
      <strong>{t("help-section")}</strong>
      <input type="search" aria-label={t("search-help-section")} placeholder={t("search-help-section")} value={search}
        onChange={(e) => setSearch(e.target.value)} />
      <p>{t("answers-to-common-questions-about-this-step-guidance")}</p>
      {filtered.map(([title, answer]) => (<details key={title}><summary>{title}</summary><p>{answer}</p></details>))}
      {!filtered.length && <p>{t("no-matching-questions")}</p>}
    </aside>
  );
}
