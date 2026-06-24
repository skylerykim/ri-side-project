import type { ValidationResult } from "../engine/types";

/**
 * Audit trail. Every validation event is recorded for traceability and data
 * integrity. Records are immutable once written. The in-memory implementation
 * here is the seam to replace with an append-only PostgreSQL table in
 * production; the API surface stays identical.
 */
export interface AuditRecord {
  auditId: string;
  user: string;
  role: string;
  sampleId: string;
  determination: "PASS" | "FAIL";
  modelId: string;
  modelVersion: string;
  criteriaId: string;
  criteriaVersion: string;
  blissSource: string;
  validationTimestamp: string;
  /** Full result snapshot, retained for report regeneration and review. */
  result: ValidationResult;
}

const records: AuditRecord[] = [];

export interface RecordInput {
  user: string;
  role: string;
  blissSource: string;
  result: ValidationResult;
}

export async function recordValidation(input: RecordInput): Promise<AuditRecord> {
  const rec: AuditRecord = {
    auditId: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    user: input.user,
    role: input.role,
    sampleId: input.result.sampleId,
    determination: input.result.determination,
    modelId: input.result.modelId,
    modelVersion: input.result.modelVersion,
    criteriaId: input.result.criteriaId,
    criteriaVersion: input.result.criteriaVersion,
    blissSource: input.blissSource,
    validationTimestamp: input.result.evaluatedAt,
    result: input.result,
  };
  records.unshift(rec);
  return rec;
}

export interface AuditQuery {
  term?: string; // matches sampleId, user, or determination
  limit?: number;
}

export async function searchAudit(query: AuditQuery = {}): Promise<AuditRecord[]> {
  const limit = query.limit ?? 100;
  const term = (query.term ?? "").trim().toLowerCase();
  const filtered = term
    ? records.filter(
        (r) =>
          r.sampleId.toLowerCase().includes(term) ||
          r.user.toLowerCase().includes(term) ||
          r.determination.toLowerCase().includes(term)
      )
    : records;
  return filtered.slice(0, limit);
}

export async function getAuditRecord(auditId: string): Promise<AuditRecord | null> {
  return records.find((r) => r.auditId === auditId) ?? null;
}

export async function getLatestForSample(sampleId: string): Promise<AuditRecord | null> {
  return records.find((r) => r.sampleId === sampleId) ?? null;
}

/** How many times each sample has been validated, keyed by sample ID. */
export async function getRunCounts(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const r of records) {
    counts[r.sampleId] = (counts[r.sampleId] ?? 0) + 1;
  }
  return counts;
}

export async function getRunCount(sampleId: string): Promise<number> {
  return records.filter((r) => r.sampleId === sampleId).length;
}
