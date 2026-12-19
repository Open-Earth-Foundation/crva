import { useRef, useState } from "react";
import { stepNames, isStep, type AssessmentForm, type Screen } from "@domain/workflow";
import { climateHazards, climateReceptors } from "@domain/climate-model";
import type { Progress } from "@domain/progress";
import { Citation } from "./suggestions";
import { questions } from "../assessment/help";
import styles from "../assessment/guide.module.css";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "clima");

type Props = { form: AssessmentForm; progress: Progress; screen: Screen };
type Entry = { question: string; reply: string; screen: Screen };

function tips({ form, progress, screen }: Props) {
  const sources = translate("your-checklist-covers-of-essential-sources-been-added", { covered: form.coverage.covered, total: form.coverage.total, documentsCount: form.documents.length, value4: form.documents.length === 1 ? translate("document-has") : translate("documents-have") });
  const gaps = progress.missing.length
    ? translate("still-to-complete", { value1: progress.missing.map((s) => stepNames[s]).join(", ") })
    : progress.unconfirmed.length
      ? translate("review-the-unconfirmed-drafts-before-preparing-the-handoff")
      : translate("all-required-steps-and-confirmations-are-complete");
  const guides: Partial<Record<Screen, string>> = {
    a1: translate("start-with-the-official-city-boundary-and-area"),
    a21: translate("describe-the-citys-location-and-features-such-as"),
    a22: translate("check-population-figures-the-census-year-and-age"),
    a23: translate("add-indicators-that-explain-how-income-livelihoods-or"),
    a24: translate("select-the-sectors-and-services-that-matter-locally"),
    a25: translate("identify-the-groups-most-exposed-to-each-hazard"),
    b12: translate("look-at-the-evidence-for-each-hazard-you"),
    b22: translate("estimate-conditions-in-2050-under-the-medium-scenario"),
    d1: translate("which-resources-make-adaptation-easier-and-what-gets"),
    e1: translate("use-the-impacts-you-assessed-in-part-c"),
    e2: translate("choose-at-least-five-key-risks-and-put", { priorityRiskIdsCount: form.priorityRiskIds.length }),
    gcom: translate("check-the-mapped-answers-this-preview-prepares-a"),
    submitted: translate("the-selected-version-is-ready-to-report-no"),
  };
  const introductory =
    guides[screen] ??
    (screen.startsWith("c")
      ? translate("work-across-the-grid-for-each-hazard-check")
      : screen.startsWith("b")
        ? translate("compare-the-historical-baseline-with-the-future-scenario")
        : gaps);
  const future = screen.startsWith("c2") || screen === "b22";
  const hazards = climateHazards(form, future);
  const receptors = climateReceptors(form, screen.endsWith("2"));
  const advice: Partial<Record<Screen, string>> = {
    a1: translate("ill-leave-questions-open-when-the-sample-evidence"),
    a21: translate("for-example-living-near-a-river-can-increase"),
    a22: translate("use-the-year-shown-in-the-census-for"),
    a23: translate("record-the-observation-year-for-each-indicator-explain"),
    a24: translate("select-the-services-your-city-depends-on-describe"),
    a25: translate("for-each-group-describe-why-it-is-affected"),
    b12: hazards.length
      ? translate("your-list-has-hazards-start-with-and-look", { hazardsCount: hazards.length, label: hazards[0].label })
      : translate("add-a-hazard-to-begin-choose-one-that"),
    b22: translate("check-which-hazards-still-apply-add-a-new"),
    c13: translate("upload-named-district-boundaries-as-geojson-or-type"),
    c23: translate("use-the-same-boundaries-as-today-or-add"),
    d1: translate("check-both-lists-the-assessment-needs-four-enabling"),
    e1: translate("open-the-impact-links-to-check-the-underlying"),
    e2: translate("write-down-why-each-selected-risk-matters-locally"),
    review:
      translate("you-can-generate-a-draft-with-gaps-after"),
    dash: translate("select-a-cell-in-the-risk-matrix-or"),
    gcom: translate("review-each-mapped-hazard-and-check-that-this"),
  };
  const matrix =
    screen.startsWith("c") && !screen.endsWith("3") && hazards.length && receptors.length
      ? translate("this-grid-links-hazards-with-select-a-cell", { hazardsCount: hazards.length, receptorsCount: receptors.length, value3: screen.endsWith("2") ? translate("sectors") : translate("groups") })
      : "";
  return { introductory, sources, gaps, nextTip: advice[screen] ?? matrix };
}

export function ClimaChat(props: Props) {
  const { form, screen } = props;
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(false);
  const toggle = (title: string) => (
    <button
      className={styles.toggle}
      type="button"
      aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}
    >
      {title}
      <span aria-hidden>{expanded ? "−" : "+"}</span>
    </button>
  );
  const [text, setText] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const messages = useRef<HTMLDivElement>(null);
  const match = (str: string) => str.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  const { introductory, gaps, sources, nextTip } = tips(props);
  const opening = [
    screen === "a1"
      ? translate("hi-elena-ill-help-you-complete-the-crva", { sources })
      : "",
    introductory,
    nextTip,
  ].filter(Boolean);
  const history = entries.filter(
    (e) => (search.trim() || e.screen === screen) && match(e.question + " " + e.reply),
  );
  const citations = [
    ...new Map(
      form.suggestions
        .filter((s) => s.key.startsWith(screen + ".") && s.citation && !s.noEvidence)
        .map((s) => [s.citation?.label || `${s.citation?.documentId}-${s.citation?.page}`, s]),
    ).values(),
  ];
  const prompts: Partial<Record<Screen, string[]>> = {
    a1: [],
    a22: [translate("explain-life-expectancy"), translate("show-sources")],
    a24: [translate("which-sectors-belong-here"), translate("show-sources")],
    a25: [translate("why-are-these-vulnerable"), translate("show-sources")],
    e2: [translate("explain-a-risk"), translate("why-at-least-5")],
    review: [translate("whats-missing"), translate("whats-optional")],
    dash: [translate("whats-missing"), translate("what-can-i-share")],
    gcom: [translate("what-happens-next"), translate("whats-missing")],
  };
  const suggestions =
    prompts[screen] ??
    (screen.startsWith("a") ? [translate("show-sources"), translate("whats-missing")] : [translate("explain-the-scale"), translate("show-sources")]);
  function ask(question: string) {
    if (!question.trim()) return;
    let reply = introductory;
    if (/life expectancy/i.test(question))
      reply =
        translate("life-expectancy-at-birth-estimates-how-long-a");
    else if (/which sectors/i.test(question))
      reply =
        translate("start-with-essential-services-such-as-healthcare-transport");
    else if (/vulnerable/i.test(question))
      reply =
        translate("exposure-health-housing-and-access-to-services-all");
    else if (/happens next/i.test(question))
      reply =
        translate("marking-this-version-ready-locks-the-assessment-for");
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
      reply = translate("this-is-a-demo-i-can-explain-this", { introductory });
    setEntries((list) => [...list, { question: question.trim(), reply, screen }]);
    setSearch("");
    setText("");
    requestAnimationFrame(() => {
      if (messages.current) messages.current.scrollTop = messages.current.scrollHeight;
    });
  }
  return (
    <aside aria-label={translate("clima")} className={styles.guide} data-expanded={expanded}>
      {toggle(translate("clima-riverton-sample-evidence"))}
      <div>
        <strong>{translate("clima-2")}</strong>
        <p>{translate("demo-riverton-sample-evidence")}</p>
      </div>
      <input
        type="search"
        placeholder={translate("search-chat-history")}
        aria-label={translate("search-chat-history")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <p className={styles.label}>
        —{" "}
        {isStep(screen)
          ? `${screen[0].toUpperCase()} · ${stepNames[screen]}`
          : screen === "dash"
            ? translate("results")
            : screen === "gcom"
              ? translate("report-to-gcom")
              : translate("review")}{" "}
        —
      </p>
      <div className={styles.messages} ref={messages} role="log" aria-label={translate("chat-history")}>
        {opening.filter(match).map((message) => (
          <div key={message} className={styles.message}>
            {message}
            {message === introductory && citations.length > 0 && (
              <div className={styles.references}>
                <div>{translate("where-this-comes-from")}</div>
                {citations.slice(0, 2).map((item, index) => (
                  <Citation item={item} key={index} />
                ))}
              </div>
            )}
          </div>
        ))}
        {history.map(({ question, reply }, index) => (
          <div key={index}>
            <p className={styles.question}>{question}</p>
            <p className={styles.message}>{reply}</p>
          </div>
        ))}
        {!history.length && !opening.some(match) && <p>{translate("no-matching-messages")}</p>}
      </div>
      {suggestions.length > 0 && (
        <div className={styles.quick}>
          <div>{translate("quick-answers")}</div>
          {suggestions.map((q) => (
            <button key={q} className="secondary" onClick={() => ask(q)}>
              {q}
            </button>
          ))}
        </div>
      )}
      <form
        className={styles.ask}
        onSubmit={(event) => {
          event.preventDefault();
          ask(text);
        }}
      >
        <input
          aria-label={translate("ask-clima-about-this-crva")}
          placeholder={translate("ask-clima-about-this-crva")}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="secondary" type="submit" disabled={!text.trim()} aria-label={translate("send")}>
          ↑
        </button>
      </form>
    </aside>
  );
}
