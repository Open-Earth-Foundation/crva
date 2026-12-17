import type { AssessmentForm, Screen, Version } from "./workflow";
import type { Progress } from "./progress";
import type { SourceVersionStatus } from "./source-version";

export interface ResultProps {
  form: AssessmentForm;
  progress: Progress;
  version: Version;
  selectVersion: (version: number) => void;
  current: boolean;
  sourceStatus?: SourceVersionStatus;
  onGenerate?: () => void;
  generating?: boolean;
}

export interface ReportProps extends ResultProps {
  screen: Extract<Screen, "report" | "report-public" | "report-reviewer" | "gcom" | "submitted">;
  onReady: () => void;
  pending: boolean;
}
