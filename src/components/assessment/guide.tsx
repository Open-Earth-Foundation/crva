import { useRef, useState } from "react";
import { stepNames, isStep, type AssessmentForm, type Screen } from "@/lib/crva/workflow";
import { climateHazards, climateReceptors } from "@/lib/crva/climate-model";
import type { Progress } from "@/lib/crva/progress";
import { Citation } from "./fields";
import styles from "./guide.module.css";

const questions = [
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
type Props = { form: AssessmentForm; progress: Progress; screen: Screen };
type Entry = { question: string; reply: string; screen: Screen };

function tips({ form, progress, screen }: Props) {
  const sources = `Your checklist covers ${form.coverage.covered} of ${form.coverage.total} essential sources. ${form.documents.length} ${form.documents.length === 1 ? "document has" : "documents have"} been added.`;
  const gaps = progress.missing.length
    ? `Still to complete: ${progress.missing.map((s) => stepNames[s]).join(", ")}.`
    : progress.unconfirmed.length
      ? "Review the unconfirmed drafts before preparing the handoff."
      : "All required steps and confirmations are complete.";
  const guides: Partial<Record<Screen, string>> = {
    a1: "Start with the official city boundary and area description. Check the terminology used in your documents against the IPCC terms.",
    a21: "Describe the city’s location and features such as rivers, coasts or hills. Explain how each changes risk.",
    a22: "Check population figures, the census year and age bands. Compare projections for 2050 with today.",
    a23: "Add indicators that explain how income, livelihoods or access to services affect vulnerability.",
    a24: "Select the sectors and services that matter locally. These become the columns of the sector impact grids in part C.",
    a25: "Identify the groups most exposed to each hazard and describe their size and location. You’ll assess each group in part C.",
    b12: "Look at the evidence for each hazard. You choose likelihood, frequency and intensity. I won’t set a level for you.",
    b22: "Estimate conditions in 2050 under the medium scenario. Set the levels and indicate when each change becomes apparent.",
    d1: "Which resources make adaptation easier and what gets in the way? Give each factor a strength and an explanation.",
    e1: "Use the impacts you assessed in part C to describe key risks. Check the affected groups or sectors, then rate each risk today and in 2050.",
    e2: `Choose at least five key risks and put them in order. You’ve selected ${form.priorityRiskIds.length} so far. The choice is yours.`,
    gcom: "Check the mapped answers. This preview prepares a handoff for the reporting module. It cannot deliver a submission to GCoM.",
    submitted: "The selected version is ready to report. No messages or files were sent to GCoM.",
  };
  const introductory =
    guides[screen] ??
    (screen.startsWith("c")
      ? "Work across the grid for each hazard. Check the evidence, then enter the impact level. The summary follows your choices."
      : screen.startsWith("b")
        ? "Compare the historical baseline with the future scenario. Check the units and your sources."
        : gaps);
  const future = screen.startsWith("c2") || screen === "b22";
  const hazards = climateHazards(form, future);
  const receptors = climateReceptors(form, screen.endsWith("2"));
  const advice: Partial<Record<Screen, string>> = {
    a1: "I’ll leave questions open when the sample evidence is missing. You can edit any proposed answer.",
    a21: "For example, living near a river can increase flood exposure. Green space can help reduce heat.",
    a22: "Use the year shown in the census for each breakdown. The age bands should cover the whole population.",
    a23: "Record the observation year for each indicator. Explain gaps in the available evidence.",
    a24: "Select the services your city depends on. Describe at least one sub-sector in every family and list its key assets.",
    a25: "For each group, describe why it is affected and where people live. Add a size estimate when you have one.",
    b12: hazards.length
      ? `Your list has ${hazards.length} hazards. Start with ${hazards[0].label} and look at the scale next to each question.`
      : "Add a hazard to begin. Choose one that has affected your city or is likely to do so.",
    b22: "Check which hazards still apply. Add a new hazard if the future projections show a change.",
    c13: "Upload named district boundaries as GeoJSON or type area names below the map. Select a hazard and choose affected districts. The same map is available in 2050.",
    c23: "Use the same boundaries as today or add a GeoJSON file. Select the affected districts separately for each scenario and hazard.",
    d1: "Check both lists. The assessment needs four enabling factors and four factors that make adaptation harder.",
    e1: "Open the impact links to check the underlying ratings before choosing today’s risk level and the level for 2050.",
    e2: "Write down why each selected risk matters locally. Move risks up or down to set the order for the report.",
    review:
      "You can generate a draft with gaps. After you improve it, generate a new version to keep both sets of results.",
    dash: "Select a cell in the risk matrix, or switch between today and 2050 to see how risk changes.",
    gcom: "Review each mapped hazard and check that this is the version you want to prepare.",
  };
  const matrix =
    screen.startsWith("c") && !screen.endsWith("3") && hazards.length && receptors.length
      ? `This grid links ${hazards.length} hazards with ${receptors.length} ${screen.endsWith("2") ? "sectors" : "groups"}. Select a cell to check the evidence or change a rating.`
      : "";
  return { introductory, sources, gaps, nextTip: advice[screen] ?? matrix };
}

export function Guide(props: Props) {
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
  if (!form.clima) {
    const filtered = questions.filter((pair) => match(pair.join(" ")));
    return (
      <aside aria-label="Help section" className={styles.guide} data-expanded={expanded}>
        {toggle("Help section")}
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

  const { introductory, gaps, sources, nextTip } = tips(props);
  const opening = [
    screen === "a1"
      ? `Hi Elena. I’ll help you complete the CRVA step by step. ${sources} These examples use Riverton sample data. Please check the citations against your own documents.`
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
    a22: ["Explain life expectancy", "Show sources"],
    a24: ["Which sectors belong here?", "Show sources"],
    a25: ["Why are these vulnerable?", "Show sources"],
    e2: ["Explain a risk", "Why at least 5?"],
    review: ["What’s missing?", "What’s optional?"],
    dash: ["What’s missing?", "What can I share?"],
    gcom: ["What happens next?", "What’s missing?"],
  };
  const suggestions =
    prompts[screen] ??
    (screen.startsWith("a") ? ["Show sources", "What’s missing?"] : ["Explain the scale", "Show sources"]);
  function ask(question: string) {
    if (!question.trim()) return;
    let reply = introductory;
    if (/life expectancy/i.test(question))
      reply =
        "Life expectancy at birth estimates how long a newborn would live under the mortality rates of that year. Enter years of life alongside the observation year.";
    else if (/which sectors/i.test(question))
      reply =
        "Start with essential services such as healthcare, transport and energy. Select the local sub-sectors that could be disrupted by a hazard.";
    else if (/vulnerable/i.test(question))
      reply =
        "Exposure, health, housing and access to services all matter. For example, older people living alone may be less able to reach a cool place during a heatwave.";
    else if (/happens next/i.test(question))
      reply =
        "Marking this version ready locks the assessment for review. Actual submission happens in the separate reporting service.";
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
      reply = `This is a demo. I can explain this step, your source coverage or what’s missing. ${introductory}`;
    setEntries((list) => [...list, { question: question.trim(), reply, screen }]);
    setSearch("");
    setText("");
    requestAnimationFrame(() => {
      if (messages.current) messages.current.scrollTop = messages.current.scrollHeight;
    });
  }
  return (
    <aside aria-label="Clima" className={styles.guide} data-expanded={expanded}>
      {toggle("✦ Clima · Riverton sample evidence")}
      <div>
        <strong>✦ Clima</strong>
        <p>Demo · Riverton sample evidence</p>
      </div>
      <input
        type="search"
        placeholder="Search chat history"
        aria-label="Search chat history"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <p className={styles.label}>
        —{" "}
        {isStep(screen)
          ? `${screen[0].toUpperCase()} · ${stepNames[screen]}`
          : screen === "dash"
            ? "Results"
            : screen === "gcom"
              ? "Report to GCoM"
              : "Review"}{" "}
        —
      </p>
      <div className={styles.messages} ref={messages} role="log" aria-label="Chat history">
        {opening.filter(match).map((message) => (
          <div key={message} className={styles.message}>
            {message}
            {message === introductory && citations.length > 0 && (
              <div className={styles.references}>
                <div>Where this comes from</div>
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
        {!history.length && !opening.some(match) && <p>No matching messages.</p>}
      </div>
      {suggestions.length > 0 && (
        <div className={styles.quick}>
          <div>Quick answers</div>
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
          aria-label="Ask Clima about this CRVA"
          placeholder="Ask Clima about this CRVA"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="secondary" type="submit" disabled={!text.trim()} aria-label="Send">
          ↑
        </button>
      </form>
    </aside>
  );
}
