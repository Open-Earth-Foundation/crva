import { districtMapKey } from "./climate-model";
import type { Crva, crvaClient } from "./client";
import { progressKey, restoreDrafts, result, userAnswer } from "./assessment-api";
import type { AssessmentData, VersionBundle } from "./workflow";
import { SOURCE_INVENTORY_KEY } from "./source-version";
import { calculateSourceCoverage } from "./sources";

type Inventory = Pick<AssessmentData, "documents" | "coverage">;
const inventoryKey = SOURCE_INVENTORY_KEY;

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
    coverage: calculateSourceCoverage(documents, coverage, data.taxonomy.essentialSources, data.crva.mode),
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

function isInventory(value: unknown): value is Inventory {
  if (!value || typeof value !== "object" || !("documents" in value) || !("coverage" in value)) return false;
  const coverage = value.coverage;
  return (
    Array.isArray(value.documents) &&
    value.documents.every((doc) => doc && doc.details && typeof doc.file === "string") &&
    !!coverage &&
    typeof coverage === "object" &&
    "rows" in coverage &&
    Array.isArray(coverage.rows) &&
    "covered" in coverage &&
    typeof coverage.covered === "number" &&
    "total" in coverage &&
    typeof coverage.total === "number"
  );
}

export function versionValues(bundle: VersionBundle, crva: Crva) {
  const restored = restoreDrafts(bundle);
  const saved = restored.answers[inventoryKey]?.value;
  const answers = Object.fromEntries(
    Object.entries(restored.answers).filter(
      ([key]) =>
        key !== districtMapKey &&
        key !== inventoryKey &&
        key !== progressKey &&
        !key.endsWith(".assessment_history") &&
        !key.endsWith(".level_draft") &&
        !key.endsWith(".priority_draft"),
    ),
  );
  // Old versions must never silently show today's document list.
  const inventory: Inventory = isInventory(saved)
    ? saved
    : {
        documents: [],
        coverage: { rows: [], total: 0, covered: 0, validation: "idle" },
      };
  return {
    ...restored,
    ...inventory,
    answers,
    hasInventory: isInventory(saved),
    crva: { ...bundle.crva, status: crva.status },
  };
}
