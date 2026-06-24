import type { BlissSample } from "../engine/types";

export interface SampleSearchQuery {
  /** Free-text term matched against sampleId, batchId, runId, or sample point. */
  term: string;
  /** Restrict search to one identifier kind; defaults to "any". */
  field?: "sampleId" | "batchId" | "runId" | "any";
  limit?: number;
}

/**
 * BLISS integration contract. The rest of the application depends only on this
 * interface, never on a concrete connection. Swap the implementation (REST API,
 * direct read-only DB connection, or automated file import) without touching the
 * engine, API routes, or UI. All access is read-only by design.
 */
export interface BlissAdapter {
  /** Connection method label, surfaced in diagnostics and the audit trail. */
  readonly source: string;
  searchSamples(query: SampleSearchQuery): Promise<BlissSample[]>;
  getSample(sampleId: string): Promise<BlissSample | null>;
  /**
   * Recent samples for the same method stream as `sampleId`, excluding it,
   * newest first. Powers the local-validation rolling window.
   */
  getRecentForStream(sampleId: string, limit: number): Promise<BlissSample[]>;
}
