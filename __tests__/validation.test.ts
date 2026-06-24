import { describe, it, expect } from "vitest";
import { validateSample, agrees } from "../lib/engine/validation";
import { predict, leverage, agreementLimit } from "../lib/engine/statistics";
import model from "../lib/models/ptm_oxygenates_v1.json";
import samplesData from "../lib/data/samples.json";
import type { BlissSample, PredictiveModel, ValidationCriteria } from "../lib/engine/types";

const MODEL = model as PredictiveModel;
const SAMPLES = samplesData as BlissSample[];

const baseCriteria: ValidationCriteria = {
  criteriaId: "TEST",
  version: "t1",
  methodCode: "TEST",
  description: "test",
  tValue: 1.964,
  rollingWindow: 30,
  minAgreeInWindow: 24,
  outlierStdResidual: 3.0,
  maxAbsDifference: null,
  updatedBy: "test",
  updatedAt: new Date().toISOString(),
};

function sample(over: Partial<BlissSample> = {}): BlissSample {
  return {
    sampleId: "T1",
    sampleDate: "2026-06-01",
    sampleTime: "10:00",
    unitName: "Tank",
    codeName: "HB",
    sampleSubType: "Final HB",
    samplePointName: "TK-TEST",
    productName: "RSV - Conv Reg Summer #9.0",
    batchId: "B1",
    runId: "R1",
    ptmOxygenates: 9.9,
    referenceOxygenates: 10.1,
    components: { methanol: 0, ethanol: 10, mtbe: 0.05, etbe: 0.05, tame: 0.05 },
    ...over,
  };
}

describe("statistics", () => {
  it("predicts on the reference scale via slope/intercept", () => {
    expect(predict(MODEL, 10)).toBeCloseTo(MODEL.intercept + MODEL.slope * 10, 10);
  });

  it("leverage is minimized at the predictor mean", () => {
    const hMean = leverage(MODEL, MODEL.predictorMean);
    const hFar = leverage(MODEL, MODEL.predictorMean + 5);
    expect(hFar).toBeGreaterThan(hMean);
    expect(hMean).toBeCloseTo(1 / MODEL.nTraining, 10);
  });

  it("agreement limit grows with leverage", () => {
    expect(agreementLimit(1.964, MODEL.sec, 0.2)).toBeGreaterThan(
      agreementLimit(1.964, MODEL.sec, 0.0)
    );
  });
});

describe("validateSample", () => {
  it("returns PASS for a sample that agrees with the model", () => {
    const r = validateSample(sample(), MODEL, baseCriteria, { history: Array(29).fill(true) });
    expect(r.determination).toBe("PASS");
    expect(r.criteria.find((c) => c.name === "Method agreement")?.passed).toBe(true);
  });

  it("FAILs and explains when the difference exceeds the agreement limit", () => {
    const r = validateSample(
      sample({ referenceOxygenates: 40 }),
      MODEL,
      baseCriteria,
      { history: Array(29).fill(true) }
    );
    expect(r.determination).toBe("FAIL");
    expect(r.failureReasons.length).toBeGreaterThan(0);
    expect(r.failureReasons.join(" ")).toMatch(/disagree|outlier|exceeds/i);
  });

  it("FAILs local validation when too few recent samples agree", () => {
    const r = validateSample(sample(), MODEL, baseCriteria, { history: Array(29).fill(false) });
    expect(r.criteria.find((c) => c.name === "Local validation")?.passed).toBe(false);
    expect(r.determination).toBe("FAIL");
  });

  it("FAILs cleanly when required data is missing", () => {
    const r = validateSample(sample({ referenceOxygenates: null }), MODEL, baseCriteria);
    expect(r.determination).toBe("FAIL");
    expect(r.failureReasons[0]).toMatch(/not available/i);
  });

  it("honors a tightened absolute difference cap from criteria", () => {
    const tight = { ...baseCriteria, maxAbsDifference: 0.01 };
    const r = validateSample(sample(), MODEL, tight, { history: Array(29).fill(true) });
    expect(r.criteria.some((c) => c.name === "Absolute difference cap")).toBe(true);
    expect(r.determination).toBe("FAIL");
  });

  it("is reproducible: same inputs yield same metrics", () => {
    const a = validateSample(sample(), MODEL, baseCriteria);
    const b = validateSample(sample(), MODEL, baseCriteria);
    expect(a.metrics).toEqual(b.metrics);
  });
});

describe("real seeded data", () => {
  it("the seeded snapshot mostly agrees with the model", () => {
    const outcomes = SAMPLES.map((s) => agrees(s, MODEL, baseCriteria));
    const passRate = outcomes.filter(Boolean).length / outcomes.length;
    expect(passRate).toBeGreaterThan(0.9);
  });
});
