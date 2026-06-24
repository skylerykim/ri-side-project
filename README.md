# Laboratory Validation Portal

A web portal for laboratory chemists. It retrieves analytical data from BLISS, applies a validated predictive model and local specification criteria, and returns a clear PASS or FAIL determination with no manual Excel calculation.

Find a sample, click one button, read the result, open a report. Built for chemists, not engineers.

## What it does

- Search BLISS by Sample ID, Batch ID, Run ID, or sample point.
- One "Run validation" button retrieves the data, applies the predictive model, computes the statistics (ASTM D6708 style cross-method validation of total oxygenates), evaluates the configurable acceptance criteria, and decides PASS or FAIL.
- Green PASS or red FAIL, with every failed criterion explained in plain language.
- One-click PDF validation report.
- Every validation is written to a searchable, immutable audit trail (user, sample, timestamp, model version, criteria version, determination).
- Acceptance limits live in a criteria store that administrators edit without code changes. Different methods can carry different thresholds.
- Authentication and role-based access (chemist vs administrator). BLISS access is read-only.

## Quick start

```bash
npm install
npm run dev      # http://localhost:3000
```

Sign in with `chemist` / `chemist` or `admin` / `admin`.

```bash
npm test         # run the validation engine test suite
npm run build    # production build
```

## How it works

The validation engine (`lib/engine`) is a set of pure, criteria-driven functions. It applies a versioned predictive model (`lib/models`), computes leverage and the agreement uncertainty `U(PPTMR) = t * SEC * sqrt(1 + h)`, checks method agreement, outliers, an optional absolute cap, and a rolling-window local validation, then records the event to the audit trail.

The BLISS connection is modular: everything depends on the `BlissAdapter` interface, and the connector (REST API, database, or file import) is selected by the `BLISS_CONNECTOR` environment variable. The deployed build uses a read-only snapshot of real records so it is fully demonstrable.

## Stack

React (Next.js App Router) on Vercel, route handlers as the API tier, `pdf-lib` for reports, Vitest for tests. The criteria and audit stores sit behind narrow async interfaces designed to swap to PostgreSQL, and the auth provider to Active Directory or SSO, with no change to callers. See [ARCHITECTURE.md](ARCHITECTURE.md) for the full design, database schema, API reference, and the production target.

## Deployment

Linked to Vercel through this Git repository. Every push to the default branch deploys. The demo needs no environment variables.
