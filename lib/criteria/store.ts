import type { ValidationCriteria } from "../engine/types";

/**
 * Criteria store. Acceptance limits live in data, never in code, so laboratory
 * administrators can change thresholds without a software release. Each method
 * (methodCode) carries its own thresholds and acceptance criteria.
 *
 * This in-memory implementation is seeded with defaults and is the single point
 * to swap for a PostgreSQL-backed store in production (same async signatures).
 */

const DEFAULTS: ValidationCriteria[] = [
  {
    criteriaId: "OXY-D6708",
    version: "2026.1",
    methodCode: "OXY-D6708",
    description: "Total Oxygenates (Vol%) predictive-vs-reference cross-method validation.",
    tValue: 1.964,
    rollingWindow: 30,
    minAgreeInWindow: 24,
    outlierStdResidual: 3.0,
    maxAbsDifference: null,
    updatedBy: "system",
    updatedAt: "2026-06-24T00:00:00.000Z",
  },
  {
    criteriaId: "OXY-RFG-TIGHT",
    version: "2026.1",
    methodCode: "OXY-RFG-TIGHT",
    description: "Reformulated gasoline oxygenates with a tightened absolute difference cap.",
    tValue: 1.964,
    rollingWindow: 30,
    minAgreeInWindow: 27,
    outlierStdResidual: 2.5,
    maxAbsDifference: 0.5,
    updatedBy: "system",
    updatedAt: "2026-06-24T00:00:00.000Z",
  },
];

const store = new Map<string, ValidationCriteria>(DEFAULTS.map((c) => [c.methodCode, c]));

export async function listCriteria(): Promise<ValidationCriteria[]> {
  return [...store.values()];
}

export async function getCriteria(methodCode: string): Promise<ValidationCriteria | null> {
  return store.get(methodCode) ?? null;
}

/** Default criteria applied when a sample's method has no specific entry. */
export async function getDefaultCriteria(): Promise<ValidationCriteria> {
  return store.get("OXY-D6708")!;
}

export async function updateCriteria(
  methodCode: string,
  patch: Partial<ValidationCriteria>,
  updatedBy: string
): Promise<ValidationCriteria> {
  const current = store.get(methodCode);
  if (!current) throw new Error(`Unknown method code: ${methodCode}`);
  const next: ValidationCriteria = {
    ...current,
    ...patch,
    methodCode: current.methodCode,
    criteriaId: current.criteriaId,
    updatedBy,
    updatedAt: new Date().toISOString(),
  };
  store.set(methodCode, next);
  return next;
}
