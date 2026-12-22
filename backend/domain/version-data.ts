import { districtMapKey } from "./climate-model";
import { withoutHistory } from "./priorities-model";
import { calculateSourceCoverage } from "./sources";
import { assessmentMode, type Taxonomy, type VersionBundle } from "./workflow";

/** What a version froze, as the results and the report show it. The working district map and
 * replaced risk judgements stay with the assessment and are never part of a report. */
export function versionValues(bundle: VersionBundle, status: VersionBundle["crva"]["status"], taxonomy: Taxonomy) {
  const { levels, terms, adaptiveFactors, priorityRiskIds, city } = bundle;
  const { documents, coverage } = bundle.sources;
  const answers = { ...bundle.answers };
  delete answers[districtMapKey({ taxonomy })];
  return {
    answers, levels, terms, adaptiveFactors, priorityRiskIds, city, documents, keyRisks: withoutHistory(bundle.keyRisks),
    coverage: calculateSourceCoverage(documents, coverage, taxonomy.essentialSources, assessmentMode(bundle.crva)),
    crva: { ...bundle.crva, status },
  };
}
