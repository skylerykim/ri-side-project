import type {
  BlissSample,
  PredictiveModel,
  ValidationCriteria,
  ValidationResult,
  CriterionResult,
} from "./types";
import {
  predict,
  leverage,
  agreementLimit,
  standardizedResidual,
  round,
} from "./statistics";

/**
 * Compute the per-sample agreement test in isolation (used both for the sample
 * under validation and for building the rolling-window history).
 */
export function agrees(
  sample: BlissSample,
  model: PredictiveModel,
  criteria: ValidationCriteria
): boolean {
  if (sample.ptmOxygenates == null || sample.referenceOxygenates == null) return false;
  const h = leverage(model, sample.ptmOxygenates);
  const predicted = predict(model, sample.ptmOxygenates);
  const difference = sample.referenceOxygenates - predicted;
  const limit = agreementLimit(criteria.tValue, model.sec, h);
  return Math.abs(difference) <= limit;
}

export interface ValidateOptions {
  /**
   * Agreement outcomes for the samples immediately preceding this one in the
   * same method stream, newest first. Used for the local (site) validation
   * rolling-count test. The current sample is added to the front internally.
   */
  history?: boolean[];
}

/**
 * Core validation. Pure function: given retrieved analytical data, a validated
 * model, and the active acceptance criteria, returns a full determination.
 * No rules are hardcoded; everything criteria-driven flows from `criteria`.
 */
export function validateSample(
  sample: BlissSample,
  model: PredictiveModel,
  criteria: ValidationCriteria,
  options: ValidateOptions = {}
): ValidationResult {
  const now = new Date().toISOString();
  const criterionResults: CriterionResult[] = [];
  const failureReasons: string[] = [];

  if (sample.ptmOxygenates == null || sample.referenceOxygenates == null) {
    criterionResults.push({
      name: "Data completeness",
      passed: false,
      detail: "BLISS record is missing the predictive or reference oxygenate result.",
    });
    failureReasons.push("Required analytical data was not available from BLISS.");
    return {
      sampleId: sample.sampleId,
      determination: "FAIL",
      metrics: {
        ptm: sample.ptmOxygenates ?? NaN,
        reference: sample.referenceOxygenates ?? NaN,
        predictedReference: NaN,
        difference: NaN,
        absDifference: NaN,
        leverage: NaN,
        standardizedResidual: NaN,
        sec: model.sec,
        tValue: criteria.tValue,
        agreementLimit: NaN,
      },
      criteria: criterionResults,
      failureReasons,
      modelId: model.modelId,
      modelVersion: model.version,
      criteriaId: criteria.criteriaId,
      criteriaVersion: criteria.version,
      evaluatedAt: now,
    };
  }

  const ptm = sample.ptmOxygenates;
  const reference = sample.referenceOxygenates;
  const h = leverage(model, ptm);
  const predictedReference = predict(model, ptm);
  const difference = reference - predictedReference;
  const absDifference = Math.abs(difference);
  const limit = agreementLimit(criteria.tValue, model.sec, h);
  const stdResid = standardizedResidual(difference, model.sec, h);

  // Criterion 1: method agreement (|Difference| within U(PPTMR)).
  const agreementPass = absDifference <= limit;
  criterionResults.push({
    name: "Method agreement",
    passed: agreementPass,
    detail: `|Difference| ${round(absDifference, 3)} Vol% vs agreement limit U(PPTMR) ${round(limit, 3)} Vol%.`,
  });
  if (!agreementPass) {
    failureReasons.push(
      `Predictive and reference results disagree: the difference of ${round(
        absDifference,
        3
      )} Vol% exceeds the allowed ${round(limit, 3)} Vol%.`
    );
  }

  // Criterion 2: outlier / standardized residual.
  const outlierPass = Math.abs(stdResid) <= criteria.outlierStdResidual;
  criterionResults.push({
    name: "Outlier check",
    passed: outlierPass,
    detail: `Standardized residual ${round(stdResid, 2)} (limit +/-${criteria.outlierStdResidual}).`,
  });
  if (!outlierPass) {
    failureReasons.push(
      `Sample is a statistical outlier (standardized residual ${round(
        stdResid,
        2
      )} exceeds +/-${criteria.outlierStdResidual}).`
    );
  }

  // Criterion 3: optional absolute difference cap.
  if (criteria.maxAbsDifference != null) {
    const capPass = absDifference <= criteria.maxAbsDifference;
    criterionResults.push({
      name: "Absolute difference cap",
      passed: capPass,
      detail: `|Difference| ${round(absDifference, 3)} Vol% vs cap ${criteria.maxAbsDifference} Vol%.`,
    });
    if (!capPass) {
      failureReasons.push(
        `Difference ${round(absDifference, 3)} Vol% exceeds the absolute limit of ${
          criteria.maxAbsDifference
        } Vol%.`
      );
    }
  }

  // Criterion 4: local (site) validation rolling-count test.
  const history = options.history ?? [];
  const window = [agreementPass, ...history].slice(0, criteria.rollingWindow);
  const agreeCount = window.filter(Boolean).length;
  const localPass = agreeCount >= criteria.minAgreeInWindow;
  criterionResults.push({
    name: "Local validation",
    passed: localPass,
    detail: `${agreeCount} of the last ${window.length} samples agree (minimum ${criteria.minAgreeInWindow} of ${criteria.rollingWindow}).`,
  });
  if (!localPass) {
    failureReasons.push(
      `Local validation not met: only ${agreeCount} of the last ${window.length} samples agree, below the required ${criteria.minAgreeInWindow}.`
    );
  }

  const determination: "PASS" | "FAIL" = criterionResults.every((c) => c.passed)
    ? "PASS"
    : "FAIL";

  return {
    sampleId: sample.sampleId,
    determination,
    metrics: {
      ptm: round(ptm, 4),
      reference: round(reference, 4),
      predictedReference: round(predictedReference, 4),
      difference: round(difference, 4),
      absDifference: round(absDifference, 4),
      leverage: round(h, 5),
      standardizedResidual: round(stdResid, 4),
      sec: round(model.sec, 4),
      tValue: criteria.tValue,
      agreementLimit: round(limit, 4),
    },
    criteria: criterionResults,
    failureReasons,
    modelId: model.modelId,
    modelVersion: model.version,
    criteriaId: criteria.criteriaId,
    criteriaVersion: criteria.version,
    evaluatedAt: now,
  };
}
