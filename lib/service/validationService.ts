import { getBlissAdapter } from "../bliss";
import { getActiveModel } from "../models";
import { getCriteria, getDefaultCriteria } from "../criteria/store";
import { validateSample, agrees } from "../engine/validation";
import { recordValidation, getRunCount } from "../audit/store";
import type { Session } from "../auth/session";
import type { BlissSample, ValidationCriteria, ValidationResult } from "../engine/types";

/**
 * Maps a sample to its method code. Reformulated gasoline (RFG / RBV / PBV)
 * uses the tightened criteria; everything else uses the default method.
 */
function methodCodeFor(sample: BlissSample): string {
  const p = (sample.productName ?? "").toUpperCase();
  if (p.includes("RFG") || p.startsWith("RBV") || p.startsWith("PBV")) return "OXY-RFG-TIGHT";
  return "OXY-D6708";
}

export interface RunValidationResult {
  sample: BlissSample;
  criteria: ValidationCriteria;
  result: ValidationResult;
  auditId: string;
  /** Times this sample had been validated before this run. */
  priorRunCount: number;
  /** Total times this sample has now been validated, including this run. */
  runCount: number;
}

/**
 * Full single-click validation: retrieve from BLISS, select model + criteria,
 * build the rolling-window history, run the engine, and record the audit event.
 */
export async function runValidation(
  sampleId: string,
  session: Session
): Promise<RunValidationResult> {
  const bliss = getBlissAdapter();
  const sample = await bliss.getSample(sampleId);
  if (!sample) {
    const e = new Error(`Sample ${sampleId} was not found in BLISS.`) as Error & { status?: number };
    e.status = 404;
    throw e;
  }

  const methodCode = methodCodeFor(sample);
  const criteria = (await getCriteria(methodCode)) ?? (await getDefaultCriteria());
  const model = getActiveModel(methodCode);

  const recent = await bliss.getRecentForStream(sampleId, criteria.rollingWindow - 1);
  const history = recent.map((s) => agrees(s, model, criteria));

  const priorRunCount = await getRunCount(sampleId);

  const result = validateSample(sample, model, criteria, { history });

  const audit = await recordValidation({
    user: session.username,
    role: session.role,
    blissSource: bliss.source,
    result,
  });

  const runCount = await getRunCount(sampleId);

  return { sample, criteria, result, auditId: audit.auditId, priorRunCount, runCount };
}
