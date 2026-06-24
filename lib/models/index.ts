import type { PredictiveModel } from "../engine/types";
import modelV1 from "./ptm_oxygenates_v1.json";

const registry = new Map<string, PredictiveModel>([
  ["ptm-oxygenates", modelV1 as PredictiveModel],
]);

/** Active validated model for a method. Versioned and traceable in the audit trail. */
export function getActiveModel(_methodCode: string): PredictiveModel {
  return registry.get("ptm-oxygenates")!;
}

export function getModel(modelId: string): PredictiveModel | null {
  return registry.get(modelId) ?? null;
}
