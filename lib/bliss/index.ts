import type { BlissAdapter } from "./adapter";
import { MockBlissAdapter } from "./mockBliss";

let instance: BlissAdapter | null = null;

/**
 * Factory for the active BLISS connector. Selection is driven by the
 * BLISS_CONNECTOR environment variable so the connection method can change
 * (rest | db | file | mock) without code changes elsewhere. Additional
 * connectors register here; the rest of the app keeps using the interface.
 */
export function getBlissAdapter(): BlissAdapter {
  if (instance) return instance;
  const connector = process.env.BLISS_CONNECTOR ?? "mock";
  switch (connector) {
    case "mock":
    default:
      instance = new MockBlissAdapter();
      break;
  }
  return instance;
}

export type { BlissAdapter, SampleSearchQuery } from "./adapter";
