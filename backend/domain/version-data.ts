import { districtMapKey } from "./climate-model";
import { progressKey, restoreDrafts } from "./answers";
import type { AssessmentData, VersionBundle } from "./workflow";
import { SOURCE_INVENTORY_KEY as inventoryKey } from "./source-version";

export type Inventory = Pick<AssessmentData, "documents" | "coverage">;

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

export function versionValues(bundle: VersionBundle, crva: VersionBundle["crva"]) {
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
  const hasInventory = isInventory(saved);
  const inventory: Inventory = hasInventory
    ? saved
    : {
        documents: [],
        coverage: { rows: [], total: 0, covered: 0, validation: "idle" },
      };
  return {
    ...restored,
    ...inventory,
    answers,
    hasInventory,
    crva: { ...bundle.crva, status: crva.status },
  };
}
