// Shared domain types for the validation engine.

/** Detailed oxygenate component readings (Vol%), as reported by the instrument. */
export interface OxygenateComponents {
  methanol: number | null;
  ethanol: number | null;
  mtbe: number | null; // Methyl Tertiary Butyl Ether
  etbe: number | null; // Ethyl Tertiary Butyl Ether
  tame: number | null; // Tertiary Amyl Methyl Ether
}

/** Raw analytical record as retrieved from BLISS for a single sample. */
export interface BlissSample {
  sampleId: string;
  sampleDate: string | null;
  sampleTime: string | null;
  unitName: string | null;
  codeName: string | null;
  sampleSubType: string | null;
  samplePointName: string | null;
  productName: string | null;
  batchId: string | null;
  runId: string | null;
  /** Predictive Test Method total oxygenates result (Vol%). */
  ptmOxygenates: number | null;
  /** Accepted reference method total oxygenates result (Vol%). */
  referenceOxygenates: number | null;
  components: OxygenateComponents | null;
}

/** Validated predictive model artifact (ASTM D6708 cross-method regression). */
export interface PredictiveModel {
  modelId: string;
  version: string;
  method: string;
  response: string;
  predictor: string;
  units: string;
  slope: number;
  intercept: number;
  /** Standard error of cross-method prediction (residual standard error). */
  sec: number;
  nTraining: number;
  degreesOfFreedom: number;
  predictorMean: number;
  predictorSumSq: number;
  fittedOn: string;
  notes?: string;
}

/** Configurable acceptance criteria for a method. Stored in the criteria DB. */
export interface ValidationCriteria {
  criteriaId: string;
  version: string;
  methodCode: string;
  description: string;
  /** Student-t multiplier used to build the agreement interval. */
  tValue: number;
  /** Rolling window size for the local (site) validation count test. */
  rollingWindow: number;
  /** Minimum number of agreeing samples required within the window. */
  minAgreeInWindow: number;
  /** Hard outlier threshold: flag when |standardized residual| exceeds this. */
  outlierStdResidual: number;
  /** Optional absolute cap on |Difference| (Vol%); null disables. */
  maxAbsDifference: number | null;
  updatedBy: string;
  updatedAt: string;
}

export interface CriterionResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ValidationMetrics {
  ptm: number;
  reference: number;
  predictedReference: number;
  difference: number;
  absDifference: number;
  leverage: number;
  standardizedResidual: number;
  sec: number;
  tValue: number;
  agreementLimit: number; // U(PPTMR)
}

export interface ValidationResult {
  sampleId: string;
  determination: "PASS" | "FAIL";
  metrics: ValidationMetrics;
  criteria: CriterionResult[];
  failureReasons: string[];
  modelId: string;
  modelVersion: string;
  criteriaId: string;
  criteriaVersion: string;
  evaluatedAt: string;
}
