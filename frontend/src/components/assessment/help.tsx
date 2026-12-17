import { useState } from "react";
import styles from "./guide.module.css";

export const questions = [
  [
    "How do I pick a level?",
    "Use the scale beside the question. Compare the evidence with the descriptions, choose a level and record a reason. Choose Don’t know for missing information, or Not applicable with a reason when the question doesn’t apply.",
  ],
  [
    "What counts as an approved source?",
    "Your city boundary and census are provided. Check the year, area, publisher, language and licence of each document you add. The checklist shows which sources are still missing.",
  ],
  [
    "Can I leave a field empty?",
    "You can generate and export a draft with gaps. Complete the required steps and confirm core answers before preparing a version for GCoM. Optional steps add detail for the C40 guideline.",
  ],
  [
    "What is the CRVA common taxonomy?",
    "A shared list of hazards, sectors and groups makes assessments comparable. You can map terms used in your documents to IPCC terms in A1.",
  ],
  [
    "How many factors or risks do I need?",
    "Include at least four factors that help and four that hold the city back. Choose and rank at least five priority risks from your key risks.",
  ],
  [
    "Who can see my answers?",
    "This preview uses a development service. Use fictional material only. Generating results or marking a version ready does not publish it or send it to GCoM.",
  ],
];

export function Help() {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(false);
  const query = search.trim().toLocaleLowerCase();
  const filtered = questions.filter((pair) => pair.join(" ").toLocaleLowerCase().includes(query));
  return (
    <aside aria-label="Help section" className={styles.guide} data-expanded={expanded}>
      <button className={styles.toggle} type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        Help section<span aria-hidden>{expanded ? "−" : "+"}</span>
      </button>
      <strong>Help section</strong>
      <input
        type="search"
        aria-label="Search help section"
        placeholder="Search help section"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <p>Answers to common questions about this step, guidance and resources.</p>
      {filtered.map(([title, answer]) => (
        <details key={title}>
          <summary>{title}</summary>
          <p>{answer}</p>
        </details>
      ))}
      {!filtered.length && <p>No matching questions.</p>}
    </aside>
  );
}
