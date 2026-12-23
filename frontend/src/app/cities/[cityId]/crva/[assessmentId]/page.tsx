import { Assessment } from "@/components/assessment";
import { demoEnabled } from "@/lib/config";

export default async function AssessmentPage({
  params,
  searchParams,
}: PageProps<"/cities/[cityId]/crva/[assessmentId]">) {
  const { cityId, assessmentId } = await params;
  const { step, version, impact } = await searchParams;
  return (
    <Assessment
      cityId={cityId}
      id={assessmentId}
      step={typeof step === "string" ? step : ""}
      impactKey={typeof impact === "string" ? impact : undefined}
      demo={demoEnabled()}
      version={typeof version === "string" ? Number(version) : undefined}
    />
  );
}
