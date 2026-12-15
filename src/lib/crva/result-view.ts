import type { AssessmentForm, Screen, Version } from "./workflow";
import type { Progress } from "./progress";

export interface ResultProps {
  form: AssessmentForm;
  progress: Progress;
  version: Version;
  selectVersion: (version: number) => void;
  current: boolean;
}

export interface ReportProps extends ResultProps {
  screen: Extract<Screen, "report" | "report-public" | "report-reviewer" | "gcom" | "submitted">;
  onReady: () => void;
  pending: boolean;
}
