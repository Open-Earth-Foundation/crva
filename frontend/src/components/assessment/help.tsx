import { TextField } from "@open-earth-foundation/gds-react";
import { useState } from "react";
import { FieldLabel } from "@/components/gds-helpers";
import styles from "./guide.module.css";
import { useTranslation } from "react-i18next";

/** Common questions with their answers, in the language shown now. */
export function useQuestions() {
  const { t } = useTranslation("assessment");
  return t("faq", { returnObjects: true }) as [string, string][];
}

export function Help() {
  const { t } = useTranslation("assessment");
  const questions = useQuestions();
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
      <TextField type="search" label={<FieldLabel accessible={t("search-help-section")} />} placeholder={t("search-help-section")} value={search}
        onChange={(e) => setSearch(e.target.value)} />
      <p>{t("answers-to-common-questions-about-this-step-guidance")}</p>
      {filtered.map(([title, answer]) => (<details key={title}><summary>{title}</summary><p>{answer}</p></details>))}
      {!filtered.length && <p>{t("no-matching-questions")}</p>}
    </aside>
  );
}
