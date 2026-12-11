import { CrvaHub } from "@/components/crva-hub";

export default async function CrvaHubPage({ params }: PageProps<"/cities/[cityId]/crva">) {
  const { cityId } = await params;
  return <CrvaHub cityId={cityId} />;
}
