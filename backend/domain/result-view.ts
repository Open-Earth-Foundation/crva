import type { AssessmentData, AssessmentForm, Screen, Version } from "./workflow";
import type { Progress } from "./progress";

/** What the city saved after the latest version; `null` when the service could not say. */
export type ChangedSinceVersion = AssessmentData["crva"]["changedSinceVersion"] | null;

export interface ResultProps {
  form: AssessmentForm;
  progress: Progress;
  version: Version;
  selectVersion: (version: number) => void;
  current: boolean;
  changed: ChangedSinceVersion;
  onGenerate?: () => void;
  generating?: boolean;
}

export interface ReportProps extends ResultProps {
  screen: Extract<Screen, "report" | "report-public" | "report-reviewer" | "gcom" | "submitted">;
  onReady: () => void;
  pending: boolean;
}
