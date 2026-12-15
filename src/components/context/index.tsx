"use client";

import type { AssessmentForm } from "@/lib/crva/workflow";

import { Baseline } from "./baseline";
import styles from "./context.module.css";
import { VulnerableGroups } from "./groups";
import { Location, Population, SocioEconomic } from "./population";
import { Sectors } from "./sectors";

/** Editable city context for both assisted and manual assessments. */
export function CityContext({ form }: { form: AssessmentForm }) {
  const content = {
    a1: Baseline,
    a21: Location,
    a22: Population,
    a23: SocioEconomic,
    a24: Sectors,
    a25: VulnerableGroups,
  };
  const Component = content[form.step as keyof typeof content];
  return Component ? (
    <div className={styles.context}>
      <Component key={form.step} form={form} />
    </div>
  ) : null;
}
