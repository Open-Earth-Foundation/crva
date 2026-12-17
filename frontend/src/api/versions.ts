import type { Inventory } from "@domain/version-data";
import type { crvaClient } from "@/api/client";
import { userAnswer } from "@domain/answers";
import { result } from "@/api/assessment-api";
import { assessmentMode, type AssessmentData } from "@domain/workflow";
import { SOURCE_INVENTORY_KEY as inventoryKey } from "@domain/source-version";
import { calculateSourceCoverage } from "@domain/sources";

export async function currentSourceInventory(
  api: ReturnType<typeof crvaClient>,
  id: string,
  data: Pick<AssessmentData, "taxonomy" | "crva">,
  signal?: AbortSignal,
): Promise<Inventory> {
  const options = { params: { path: { crva_id: id } }, signal };
  const [documents, coverage] = await Promise.all([
    result(api.GET("/crva/{crva_id}/documents", options)),
    result(api.GET("/crva/{crva_id}/source-coverage", options)),
  ]);
  return {
    documents,
    coverage: calculateSourceCoverage(documents, coverage, data.taxonomy.essentialSources, assessmentMode(data.crva)),
  };
}

/** The version contract freezes answers, but omits the document catalogue.
 * Keep just the source metadata alongside the answers, never the PDF contents. */
export async function generateVersion(api: ReturnType<typeof crvaClient>, id: string, inventory: Inventory) {
  const path = { crva_id: id };
  const documents = inventory.documents.map((document) => ({ ...document, latestRun: null }));
  await result(
    api.PUT("/crva/{crva_id}/answers", {
      params: { path, query: { step: "a1" } },
      body: { [inventoryKey]: userAnswer({ documents, coverage: inventory.coverage }) },
    }),
  );
  return result(api.POST("/crva/{crva_id}/generate", { params: { path } }));
}
