# Laboratory Validation Portal - Architecture and Design

A web portal that retrieves analytical data from BLISS, applies a validated predictive model and local specification criteria, and returns a clear pass/fail determination without manual Excel calculation.

This document is the complete design: architecture, validation logic, database schema, API design, workflow, UI, reporting, audit trail, testing, and deployment. It describes both what is built and deployed in this repository today and the production target.

## 1. Goal and users

Primary users are laboratory chemists with limited technical background. The portal must let a chemist find a sample, run validation, read the result, and produce a report in a few clicks. It removes manual calculations, eliminates transcription errors, and standardizes the determination.

Workflow:

1. A chemist runs a sample on an instrument.
2. Instrument data transfers automatically into BLISS.
3. The chemist searches the portal by Sample ID, Batch ID, or Run ID.
4. The chemist clicks one "Run validation" button.
5. The system retrieves the analytical data, applies the predictive model, computes the statistics, evaluates the local criteria, and shows a green PASS or red FAIL with plain-language reasons.
6. The chemist opens a PDF report. The event is written to the audit trail.

## 2. The validation problem (derived from the source data)

The reference dataset is a refinery oxygenate log (`Book.xlsx`, 117 sample records). Each sample carries two independent measurements of Total Oxygenates (Vol%):

- `ptmOxygenates` - the Predictive Test Method (PTM) result, the faster alternative method.
- `referenceOxygenates` - the accepted reference method result (the laboratory's primary method).

Plus the detailed oxygenate breakdown used in the report: methanol, ethanol, MTBE (methyl tertiary butyl ether), ETBE (ethyl tertiary butyl ether), and TAME (tertiary amyl methyl ether), all in Vol%.

The task is an ASTM D6708 style cross-method validation: confirm that the predictive method agrees with the reference method for this sample, and that the method as a whole still passes local (site) validation over a rolling window.

The source workbook computes, per sample: `Difference`, `Leverage`, `t`, `SEC`, `U(PPTMR)`, an `Outlier` flag, an agreement pass/fail, and a rolling `Validation` count with a `Pass/Fail`. The engine reproduces this logic in code, driven entirely by a versioned model and configurable criteria.

## 3. Validation engine

The engine is a set of pure functions (`lib/engine`). No acceptance rule is hardcoded; all thresholds come from the criteria record.

### 3.1 Predictive model

The validated model is a regression of the reference method on the predictive method, fitted by ordinary least squares over the historical data and stored as a versioned artifact (`lib/models/ptm_oxygenates_v1.json`):

```
predictedReference = intercept + slope * ptm
```

The artifact also stores `SEC` (the residual standard error of the regression, the standard error of cross-method prediction), the training count `n`, the predictor mean, and the predictor sum of squares. These let the engine compute leverage and uncertainty for any new point without refitting.

### 3.2 Per-sample statistics

For a sample with predictive result `x` and reference result `y`:

```
predicted   = intercept + slope * x
difference  = y - predicted
leverage h  = 1/n + (x - predictorMean)^2 / predictorSumSq
U(PPTMR)    = t * SEC * sqrt(1 + h)          (agreement uncertainty)
stdResidual = difference / (SEC * sqrt(1 + h))
```

`t` is the Student-t multiplier from the criteria record (1.964 in the source data). Leverage is smallest at the calibration centroid and grows for samples far from it, widening the agreement band exactly as the workbook does.

### 3.3 Acceptance criteria evaluated

1. **Method agreement** - PASS when `|difference| <= U(PPTMR)`.
2. **Outlier check** - PASS when `|stdResidual| <= outlierStdResidual`.
3. **Absolute difference cap** - optional; PASS when `|difference| <= maxAbsDifference` (skipped when null).
4. **Local validation** - of the last `rollingWindow` samples (this one plus prior method history), at least `minAgreeInWindow` must pass the agreement test.

The determination is PASS only when every applicable criterion passes. Each failed criterion produces a plain-language reason shown to the chemist and stored in the audit record.

Every metric is rounded deterministically, so the same inputs always yield the same output. This reproducibility is asserted in the test suite and is the basis for traceability.

## 4. System architecture

```
                Browser (React UI, app/page.tsx)
                          |
                          v
   Next.js route handlers (app/api/*)   <-- authentication + RBAC guard
                          |
        +-----------------+--------------------+
        |                 |                    |
  BLISS adapter      Validation engine     Criteria store
  (lib/bliss)         (lib/engine)         (lib/criteria)
        |                 |                    |
   read-only          pure functions      method thresholds
   data source                                 |
                          |                Audit store (lib/audit)
                          v
                   PDF report (lib/report, pdf-lib)
```

- **Frontend**: React (Next.js App Router), a single portal page with three tabs (Validate, Audit trail, Criteria) plus a sign-in screen. Clean, minimal, white with small green and pink accents.
- **Backend**: Next.js route handlers act as the API tier. They authenticate, enforce role-based access, orchestrate BLISS + engine + criteria + audit, and stream PDF reports.
- **Calculation**: the engine in `lib/engine`. In production the same statistics can run in a Python FastAPI service with Pandas, NumPy, SciPy, and scikit-learn; the math and the model artifact format are identical.
- **Persistence**: criteria and audit are stores behind narrow async interfaces, seeded in memory for the deployed demo and designed to swap to PostgreSQL with no change to callers.

### 4.1 Why this stack ships today, and the production target

The recommended production stack is React + FastAPI + PostgreSQL + a Pandas/NumPy/SciPy/scikit-learn engine, integrated with Active Directory or SSO. That target is fully specified below.

The deployed application uses Next.js (React) with route handlers so it runs on Vercel out of the box and is demonstrable immediately end to end. The seams that change for production (BLISS connector, criteria store, audit store, identity provider) are all isolated behind interfaces, so moving to FastAPI + PostgreSQL + AD is an implementation swap, not a redesign.

## 5. BLISS integration layer

The integration is modular by contract. Everything depends only on `BlissAdapter` (`lib/bliss/adapter.ts`); nothing depends on a concrete connection. The connector is chosen by the `BLISS_CONNECTOR` environment variable through a factory (`lib/bliss/index.ts`).

```ts
interface BlissAdapter {
  readonly source: string;
  searchSamples(query): Promise<BlissSample[]>;
  getSample(sampleId): Promise<BlissSample | null>;
  getRecentForStream(sampleId, limit): Promise<BlissSample[]>;
}
```

Three production connectors implement the same interface:

- **REST API** - calls BLISS web services with a read-only service account.
- **Direct database** - a read-only connection or replica with a least-privilege account.
- **File import** - watches an export directory and ingests automated extracts.

The deployed connector (`MockBlissAdapter`) is backed by a read-only snapshot of real records so the portal is fully usable. Access is read-only by design in every connector; the portal never writes to BLISS.

## 6. Database schema (PostgreSQL production target)

```sql
-- Read-only mirror or live view of BLISS analytical results.
-- In production this is the BLISS connection, not a table the app writes.
CREATE TABLE bliss_sample (
  sample_id            TEXT PRIMARY KEY,
  sample_date          DATE,
  sample_time          TIME,
  unit_name            TEXT,
  code_name            TEXT,
  sample_sub_type      TEXT,
  sample_point_name    TEXT,
  product_name         TEXT,
  batch_id             TEXT,
  run_id               TEXT,
  ptm_oxygenates       NUMERIC,
  reference_oxygenates NUMERIC,
  component_methanol   NUMERIC,
  component_ethanol    NUMERIC,
  component_mtbe       NUMERIC,
  component_etbe       NUMERIC,
  component_tame       NUMERIC
);
CREATE INDEX idx_sample_batch ON bliss_sample (batch_id);
CREATE INDEX idx_sample_run   ON bliss_sample (run_id);
CREATE INDEX idx_sample_point ON bliss_sample (sample_point_name);

-- Validated predictive models, versioned and immutable.
CREATE TABLE predictive_model (
  model_id        TEXT,
  version         TEXT,
  method          TEXT NOT NULL,
  predictor       TEXT NOT NULL,
  response        TEXT NOT NULL,
  slope           NUMERIC NOT NULL,
  intercept       NUMERIC NOT NULL,
  sec             NUMERIC NOT NULL,
  n_training      INTEGER NOT NULL,
  predictor_mean  NUMERIC NOT NULL,
  predictor_sumsq NUMERIC NOT NULL,
  fitted_on       DATE NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (model_id, version)
);

-- Configurable acceptance criteria. Editable by administrators, versioned.
CREATE TABLE validation_criteria (
  criteria_id          TEXT,
  version              TEXT,
  method_code          TEXT NOT NULL,
  description          TEXT,
  t_value              NUMERIC NOT NULL,
  rolling_window       INTEGER NOT NULL,
  min_agree_in_window  INTEGER NOT NULL,
  outlier_std_residual NUMERIC NOT NULL,
  max_abs_difference   NUMERIC,            -- nullable: disables the cap
  updated_by           TEXT NOT NULL,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (criteria_id, version)
);

-- Append-only audit trail. One row per validation event.
CREATE TABLE validation_audit (
  audit_id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app_user             TEXT NOT NULL,
  user_role            TEXT NOT NULL,
  sample_id            TEXT NOT NULL,
  determination        TEXT NOT NULL CHECK (determination IN ('PASS','FAIL')),
  model_id             TEXT NOT NULL,
  model_version        TEXT NOT NULL,
  criteria_id          TEXT NOT NULL,
  criteria_version     TEXT NOT NULL,
  bliss_source         TEXT NOT NULL,
  validation_timestamp TIMESTAMPTZ NOT NULL,
  result_json          JSONB NOT NULL      -- full metrics + criteria snapshot
);
CREATE INDEX idx_audit_sample ON validation_audit (sample_id);
CREATE INDEX idx_audit_user   ON validation_audit (app_user);
CREATE INDEX idx_audit_time   ON validation_audit (validation_timestamp DESC);
-- Integrity: revoke UPDATE/DELETE from the app role; inserts only.
```

The deployed demo seeds the same model and criteria shapes in memory (`lib/criteria/store.ts`, `lib/audit/store.ts`, `lib/models`).

## 7. API design

All endpoints require an authenticated session. Mutating and admin endpoints enforce role.

| Method | Path | Role | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | public | Authenticate, set session cookie |
| POST | `/api/auth/logout` | any | Clear session |
| GET | `/api/auth/me` | any | Current session |
| GET | `/api/bliss/search?term=&field=` | chemist, admin | Search BLISS samples (read-only) |
| POST | `/api/validate` | chemist, admin | Run validation for a `sampleId`, record audit |
| GET | `/api/report?auditId=` | chemist, admin | Stream the PDF report |
| GET | `/api/audit?term=` | chemist, admin | Search the audit trail |
| GET | `/api/criteria` | chemist, admin | List method criteria |
| PUT | `/api/criteria` | admin | Update a method's thresholds |

`POST /api/validate` returns the retrieved sample, the applied criteria, the full result (metrics, per-criterion pass/fail, failure reasons, model and criteria versions), and the new `auditId`.

## 8. User interface

One page, three tabs, minimal chrome.

- **Sign in** - laboratory credentials. Demo accounts: `chemist/chemist`, `admin/admin`.
- **Validate** - a single search box (Sample ID, Batch ID, Run ID, or sample point) and a results list. Each row has one "Run validation" button. The result panel shows a large green PASS or red FAIL, a metrics grid, a per-criterion checklist, a plain-language "Why this sample failed" box when relevant, and an "Open PDF report" button. Model, criteria, and audit identifiers are shown as a quiet footer so technical detail is available without cluttering the workflow.
- **Audit trail** - searchable table of every validation event with a link to each PDF.
- **Criteria** - per-method thresholds. Administrators edit and save; chemists see read-only.

Design language: white canvas, generous spacing, one accent pair (green for pass, pink for fail), tabular numerics for figures.

## 9. Reporting

`lib/report/pdf.ts` builds a one-page A4 PDF with `pdf-lib` (pure JavaScript, no native dependency, runs in serverless). The report contains sample information, date and time of analysis, the model and criteria versions, calculated statistics (PTM, reference, predicted, difference, agreement limit, leverage, standardized residual, SEC), the applied acceptance criteria with per-criterion outcome, the failure reasons, and the final determination as a colored badge. Reports regenerate deterministically from the stored audit record, so a report can always be reproduced.

## 10. Audit trail and data integrity

Every validation writes one immutable audit record capturing user, role, sample ID, timestamp, model version, criteria version, BLISS source, determination, and a full result snapshot. Records are searchable by sample, user, or result and retained for reproduction and review. In production the audit table is append-only at the database grant level. Because the determination is a pure function of the retrieved data, the model version, and the criteria version, any past result is fully traceable and reproducible.

## 11. Security

- **Authentication** - session-based. The demo provider has a fixed directory and a signed httpOnly cookie. Production swaps in Active Directory or SSO (OIDC or SAML) behind the same `Session` shape; routes do not change.
- **Authorization** - role-based. Chemists run validations and read; administrators also edit criteria. Enforced server-side by `requireRole` on every protected route.
- **Read-only BLISS** - every connector reads; the portal never writes to BLISS.
- **Audit logging** - comprehensive and immutable, as above.
- **Transport** - HTTPS in production (provided by Vercel); the session cookie is `secure` in production.

## 12. Testing

`__tests__/validation.test.ts` (Vitest) covers the statistics (prediction, leverage minimized at the centroid, uncertainty growing with leverage), the engine (PASS path, agreement failure with reasons, local-validation failure, missing-data handling, the optional cap, and reproducibility), and a data-level check that the seeded snapshot agrees with the model at a high rate. Run with `npm test`.

The production framework extends this with: API contract tests per endpoint, RBAC tests (chemist blocked from criteria edits, admin allowed), a golden-master suite that pins engine outputs for a fixed sample set so model or code changes are caught, BLISS connector integration tests against a sandbox, and an end-to-end test of search to validate to report to audit.

## 13. Deployment

- **Hosting** - Vercel, linked to this Git repository; every push to the default branch deploys.
- **Build** - `npm run build`. No environment variables are required for the demo; `BLISS_CONNECTOR` selects the connector when production connectors are added.
- **Production additions** - provision PostgreSQL, point the criteria and audit stores at it, register the live BLISS connector and its read-only credentials, and wire the identity provider. Each is an isolated change behind an existing interface.

## 14. Repository map

```
app/                      React UI (page.tsx) + API route handlers
  api/                    auth, bliss/search, validate, report, audit, criteria
lib/
  engine/                 types, statistics, validation (pure, criteria-driven)
  models/                 versioned predictive model artifact + loader
  bliss/                  adapter interface, mock connector, factory
  criteria/               configurable acceptance criteria store
  audit/                  immutable audit trail store
  report/                 PDF report builder
  service/                validation orchestration
  auth/                   session + role-based access guard
  data/                   read-only BLISS snapshot (seeded from Book.xlsx)
__tests__/                engine and statistics tests
```
