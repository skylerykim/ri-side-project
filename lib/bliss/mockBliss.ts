import type { BlissAdapter, SampleSearchQuery } from "./adapter";
import type { BlissSample } from "../engine/types";
import samples from "../data/samples.json";

const DATA = samples as BlissSample[];

/**
 * Reference BLISS adapter backed by an in-repo snapshot of real laboratory
 * records (read-only). Stands in for the live BLISS REST/DB connection so the
 * portal is fully demonstrable. Implements the same contract a production
 * connector must satisfy.
 */
export class MockBlissAdapter implements BlissAdapter {
  readonly source = "BLISS snapshot (read-only file import)";

  async searchSamples(query: SampleSearchQuery): Promise<BlissSample[]> {
    const term = query.term.trim().toLowerCase();
    const limit = query.limit ?? 25;
    if (!term) return DATA.slice(0, limit);
    const field = query.field ?? "any";
    const match = (s: BlissSample) => {
      const fields =
        field === "any"
          ? [s.sampleId, s.batchId, s.runId, s.samplePointName, s.productName]
          : [s[field]];
      return fields.some((v) => (v ?? "").toString().toLowerCase().includes(term));
    };
    return DATA.filter(match).slice(0, limit);
  }

  async getSample(sampleId: string): Promise<BlissSample | null> {
    return DATA.find((s) => s.sampleId === sampleId) ?? null;
  }

  async getRecentForStream(sampleId: string, limit: number): Promise<BlissSample[]> {
    const target = DATA.find((s) => s.sampleId === sampleId);
    if (!target) return [];
    const idx = DATA.indexOf(target);
    // Data is stored newest-first. The local-validation window pools the most
    // recent prior samples of the same method (all oxygenate samples here),
    // matching how the laboratory tracks rolling site precision.
    return DATA.filter((_, i) => i > idx).slice(0, limit);
  }
}
