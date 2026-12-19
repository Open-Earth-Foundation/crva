import { useRef, useState } from "react";
import { stepNames, isStep, type AssessmentForm, type Screen } from "@domain/workflow";
import { climateHazards, climateReceptors } from "@domain/climate-model";
import type { Progress } from "@domain/progress";
import { Citation } from "./suggestions";
import { questions } from "../assessment/help";
import styles from "../assessment/guide.module.css";
import { i18n } from "@/i18n";

const t = i18n.getFixedT(null, "clima");

type Props = { form: AssessmentForm; progress: Progress; screen: Screen };
type Entry = { question: string; reply: string; screen: Screen };

function tips({ form, progress, screen }: Props) {
  const sources = t("your-checklist-covers-of-essential-sources-been-added", { covered: form.coverage.covered, total: form.coverage.total, documentsCount: form.documents.length, value4: form.documents.length === 1 ? t("document-has") : t("documents-have") });
  const gaps = progress.missing.length
    ? t("still-to-complete", { value1: progress.missing.map((s) => stepNames[s]).join(", ") })
    : progress.unconfirmed.length
      ? t("review-the-unconfirmed-drafts-before-preparing-the-handoff")
      : t("all-required-steps-and-confirmations-are-complete");
  const introductory = t([`guides.${screen}`, `guides.${screen[0]}`], {
    priorityRiskIdsCount: form.priorityRiskIds.length, defaultValue: gaps,
  });
  const future = screen.startsWith("c2") || screen === "b22";
  const hazards = climateHazards(form, future);
  const receptors = climateReceptors(form, screen.endsWith("2"));
  const matrix =
    screen.startsWith("c") && !screen.endsWith("3") && hazards.length && receptors.length
      ? t("this-grid-links-hazards-with-select-a-cell", { hazardsCount: hazards.length, receptorsCount: receptors.length, value3: screen.endsWith("2") ? t("sectors") : t("groups") })
      : "";
  const tip = screen === "b12" && !hazards.length ? "b12-empty" : screen;
  const nextTip = t(`advice.${tip}`, { hazardsCount: hazards.length, label: hazards[0]?.label, defaultValue: matrix });
  return { introductory, sources, gaps, nextTip };
}

export function ClimaChat(props: Props) {
  const { form, screen } = props;
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [text, setText] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const messages = useRef<HTMLDivElement>(null);
  const match = (str: string) => str.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  const { introductory, gaps, sources, nextTip } = tips(props);
  const opening = [screen === "a1" ? t("hi-elena-ill-help-you-complete-the-crva", { sources }) : "", introductory, nextTip].filter(Boolean);
  const history = entries.filter((e) => (search.trim() || e.screen === screen) && match(e.question + " " + e.reply));
  const citations = [
    ...new Map(
      form.suggestions.filter((s) => s.key.startsWith(screen + ".") && s.citation && !s.noEvidence)
        .map((s) => [s.citation?.label || `${s.citation?.documentId}-${s.citation?.page}`, s]),
    ).values(),
  ];
  const prompts: Partial<Record<Screen, string[]>> = {
    a1: [], a22: [t("explain-life-expectancy"), t("show-sources")],
    a24: [t("which-sectors-belong-here"), t("show-sources")],
    a25: [t("why-are-these-vulnerable"), t("show-sources")], e2: [t("explain-a-risk"), t("why-at-least-5")],
    review: [t("whats-missing"), t("whats-optional")], dash: [t("whats-missing"), t("what-can-i-share")],
    gcom: [t("what-happens-next"), t("whats-missing")],
  };
  const suggestions =
    prompts[screen] ?? (screen.startsWith("a") ? [t("show-sources"), t("whats-missing")] : [t("explain-the-scale"), t("show-sources")]);
  function ask(question: string) {
    if (!question.trim()) return;
    let reply: string;
    if (/life expectancy/i.test(question))
      reply = t("life-expectancy-at-birth-estimates-how-long-a");
    else if (/which sectors/i.test(question))
      reply = t("start-with-essential-services-such-as-healthcare-transport");
    else if (/vulnerable/i.test(question))
      reply = t("exposure-health-housing-and-access-to-services-all");
    else if (/happens next/i.test(question))
      reply = t("marking-this-version-ready-locks-the-assessment-for");
    else if (/source|evidence|document/i.test(question)) reply = sources;
    else if (/missing|progress|left|finish/i.test(question)) reply = gaps;
    else if (/level|scale/i.test(question)) reply = questions[0][1];
    else if (/optional|empty/i.test(question)) reply = questions[2][1];
    else if (/at least|how many/i.test(question)) reply = questions[4][1];
    else if (/share|publish|public/i.test(question)) reply = questions[5][1];
    else if (/risk/i.test(question) && form.keyRisks[0]) {
      const first = form.keyRisks[0];
      reply = form.value(`e1.${first.id}.description`, first.name);
    } else
      reply = t("this-is-a-demo-i-can-explain-this", { introductory });
    setEntries((list) => [...list, { question: question.trim(), reply, screen }]);
    setSearch("");
    setText("");
    requestAnimationFrame(() => { if (messages.current) messages.current.scrollTop = messages.current.scrollHeight; });
  }
  return (
    <aside aria-label={t("clima")} className={styles.guide} data-expanded={expanded}>
      <button className={styles.toggle} type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {t("clima-riverton-sample-evidence")}<span aria-hidden>{expanded ? "−" : "+"}</span>
      </button>
      <div><strong>{t("clima-2")}</strong><p>{t("demo-riverton-sample-evidence")}</p></div>
      <input type="search" placeholder={t("search-chat-history")} aria-label={t("search-chat-history")} value={search}
        onChange={(e) => setSearch(e.target.value)} />
      <p className={styles.label}>
        —{" "}
        {isStep(screen)
          ? `${screen[0].toUpperCase()} · ${stepNames[screen]}`
          : screen === "dash" ? t("results") : screen === "gcom" ? t("report-to-gcom") : t("review")}{" "}
        —
      </p>
      <div className={styles.messages} ref={messages} role="log" aria-label={t("chat-history")}>
        {opening.filter(match).map((message) => (
          <div key={message} className={styles.message}>
            {message}
            {message === introductory && citations.length > 0 && (
              <div className={styles.references}>
                <div>{t("where-this-comes-from")}</div>
                {citations.slice(0, 2).map((item, index) => (<Citation item={item} key={index} />))}
              </div>
            )}
          </div>
        ))}
        {history.map(({ question, reply }, index) => (
          <div key={index}><p className={styles.question}>{question}</p><p className={styles.message}>{reply}</p></div>
        ))}
        {!history.length && !opening.some(match) && <p>{t("no-matching-messages")}</p>}
      </div>
      {suggestions.length > 0 && (
        <div className={styles.quick}>
          <div>{t("quick-answers")}</div>
          {suggestions.map((q) => (<button key={q} className="secondary" onClick={() => ask(q)}>{q}</button>))}
        </div>
      )}
      <form className={styles.ask} onSubmit={(event) => {
          event.preventDefault();
          ask(text); }}>
        <input aria-label={t("ask-clima-about-this-crva")} placeholder={t("ask-clima-about-this-crva")} value={text}
          onChange={(e) => setText(e.target.value)} />
        <button className="secondary" type="submit" disabled={!text.trim()} aria-label={t("send")}>
          ↑
        </button>
      </form>
    </aside>
  );
}
