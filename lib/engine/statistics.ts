import type { PredictiveModel } from "./types";

/**
 * Apply the predictive (calibration) model to a predictor value.
 * Returns the predicted reference-method result on the reference scale.
 */
export function predict(model: PredictiveModel, x: number): number {
  return model.intercept + model.slope * x;
}

/**
 * Leverage of a single prediction point for a simple linear regression:
 *   h = 1/n + (x - xbar)^2 / Sxx
 * High leverage points sit far from the calibration centroid and carry more
 * prediction uncertainty.
 */
export function leverage(model: PredictiveModel, x: number): number {
  return 1 / model.nTraining + Math.pow(x - model.predictorMean, 2) / model.predictorSumSq;
}

/**
 * Agreement uncertainty for a predicted value (ASTM D6708 style):
 *   U(PPTMR) = t * SEC * sqrt(1 + h)
 */
export function agreementLimit(tValue: number, sec: number, h: number): number {
  return tValue * sec * Math.sqrt(1 + h);
}

/**
 * Standardized residual of an observed difference against the prediction
 * standard error at this leverage:  d / (SEC * sqrt(1 + h))
 */
export function standardizedResidual(difference: number, sec: number, h: number): number {
  const denom = sec * Math.sqrt(1 + h);
  if (denom === 0) return 0;
  return difference / denom;
}

export function round(value: number, places = 4): number {
  const f = Math.pow(10, places);
  return Math.round(value * f) / f;
}
