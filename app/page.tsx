"use client";

import { useEffect, useState, useCallback } from "react";
import type { BlissSample, ValidationResult, ValidationCriteria } from "@/lib/engine/types";

interface Session {
  username: string;
  displayName: string;
  role: "chemist" | "admin";
}

type Tab = "validate" | "audit" | "criteria";

export default function Page() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setSession(d.session))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return null;
  if (!session) return <Login onLogin={setSession} />;
  return <Portal session={session} onLogout={() => setSession(null)} />;
}

function Login({ onLogin }: { onLogin: (s: Session) => void }) {
  const [username, setUsername] = useState("chemist");
  const [password, setPassword] = useState("chemist");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError("");
    const r = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const d = await r.json();
    setBusy(false);
    if (!r.ok) return setError(d.error || "Sign in failed.");
    onLogin(d.session);
  };

  return (
    <div className="shell login-wrap">
      <div className="card login">
        <div className="brand" style={{ marginBottom: 18 }}>
          <span className="dot" />
          <div>
            <h1>Validation Portal</h1>
            <p>Laboratory sample validation</p>
          </div>
        </div>
        <h2>Sign in</h2>
        <p>Use your laboratory credentials. Demo: chemist / chemist or admin / admin.</p>
        <input
          className="input"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Username"
        />
        <input
          className="input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          onKeyDown={(e) => e.key === "Enter" && submit()}
        />
        {error && <div className="error">{error}</div>}
        <button className="btn" onClick={submit} disabled={busy} style={{ marginTop: 8 }}>
          {busy ? <span className="spin" /> : "Sign in"}
        </button>
      </div>
    </div>
  );
}

function Portal({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>("validate");

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    onLogout();
  };

  return (
    <div className="shell">
      <div className="topbar">
        <div className="brand">
          <span className="dot" />
          <div>
            <h1>Validation Portal</h1>
            <p>BLISS oxygenate cross-method validation</p>
          </div>
        </div>
        <div className="userchip">
          <span>
            {session.displayName} ({session.role})
          </span>
          <button className="btn ghost" onClick={logout} style={{ padding: "8px 12px" }}>
            Sign out
          </button>
        </div>
      </div>

      <div className="tabs">
        <button className={`tab ${tab === "validate" ? "active" : ""}`} onClick={() => setTab("validate")}>
          Validate
        </button>
        <button className={`tab ${tab === "audit" ? "active" : ""}`} onClick={() => setTab("audit")}>
          Audit trail
        </button>
        <button className={`tab ${tab === "criteria" ? "active" : ""}`} onClick={() => setTab("criteria")}>
          Criteria
        </button>
      </div>

      {tab === "validate" && <Validate />}
      {tab === "audit" && <Audit />}
      {tab === "criteria" && <Criteria session={session} />}
    </div>
  );
}

function Validate() {
  const [term, setTerm] = useState("");
  const [samples, setSamples] = useState<BlissSample[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [validating, setValidating] = useState<string | null>(null);
  const [result, setResult] = useState<{
    sample: BlissSample;
    result: ValidationResult;
    auditId: string;
  } | null>(null);

  const search = useCallback(async () => {
    setSearching(true);
    setError("");
    const r = await fetch(`/api/bliss/search?term=${encodeURIComponent(term)}`);
    const d = await r.json();
    setSearching(false);
    if (!r.ok) return setError(d.error || "Search failed.");
    setSamples(d.samples);
  }, [term]);

  useEffect(() => {
    search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runValidation = async (sampleId: string) => {
    setValidating(sampleId);
    setError("");
    setResult(null);
    const r = await fetch("/api/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sampleId }),
    });
    const d = await r.json();
    setValidating(null);
    if (!r.ok) return setError(d.error || "Validation failed.");
    setResult({ sample: d.sample, result: d.result, auditId: d.auditId });
  };

  return (
    <>
      <div className="card">
        <div className="searchrow">
          <input
            className="input"
            placeholder="Search by Sample ID, Batch ID, Run ID, or sample point"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && search()}
          />
          <button className="btn ghost" onClick={search} disabled={searching}>
            {searching ? <span className="spin" style={{ borderTopColor: "#16171b" }} /> : "Search"}
          </button>
        </div>
        <div className="hint">
          Instrument data flows automatically into BLISS. Find a sample, then click Run validation.
        </div>
        {error && <div className="error">{error}</div>}

        {samples.length > 0 && (
          <div className="results">
            {samples.map((s) => (
              <div className="resultrow" key={s.sampleId}>
                <div>
                  <div className="sid">{s.sampleId}</div>
                  <div className="meta">
                    {s.samplePointName} &middot; {s.productName} &middot; {s.sampleDate}
                  </div>
                </div>
                <button className="btn" onClick={() => runValidation(s.sampleId)} disabled={validating === s.sampleId}>
                  {validating === s.sampleId ? <span className="spin" /> : "Run validation"}
                </button>
              </div>
            ))}
          </div>
        )}
        {samples.length === 0 && !searching && <div className="hint">No matching samples in BLISS.</div>}
      </div>

      {result && <ResultView data={result} />}
    </>
  );
}

function ResultView({
  data,
}: {
  data: { sample: BlissSample; result: ValidationResult; auditId: string };
}) {
  const { sample, result, auditId } = data;
  const pass = result.determination === "PASS";
  const m = result.metrics;

  const metricList: [string, string][] = [
    ["Predictive (PTM)", `${m.ptm} Vol%`],
    ["Reference", `${m.reference} Vol%`],
    ["Predicted ref.", `${m.predictedReference} Vol%`],
    ["Difference", `${m.difference} Vol%`],
    ["Agreement limit", `${m.agreementLimit} Vol%`],
    ["Leverage", `${m.leverage}`],
    ["Std. residual", `${m.standardizedResidual}`],
    ["SEC", `${m.sec}`],
  ];

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div className="verdict">
          <span className={`big ${pass ? "pass" : "fail"}`}>{result.determination}</span>
          <div>
            <div style={{ fontWeight: 600 }}>Sample {sample.sampleId}</div>
            <div className="meta muted" style={{ fontSize: 13 }}>
              {sample.productName} &middot; {sample.samplePointName}
            </div>
          </div>
        </div>
        <a className="btn ghost" href={`/api/report?auditId=${auditId}`} target="_blank" rel="noreferrer">
          Open PDF report
        </a>
      </div>

      <div className="metrics">
        {metricList.map(([k, v]) => (
          <div className="metric" key={k}>
            <div className="k">{k}</div>
            <div className="v">{v}</div>
          </div>
        ))}
      </div>

      <div className="section-title">Acceptance criteria</div>
      <div className="criteria-list">
        {result.criteria.map((c) => (
          <div className="crit" key={c.name}>
            <span className={`pill ${c.passed ? "ok" : "no"}`}>{c.passed ? "PASS" : "FAIL"}</span>
            <div>
              <div className="name">{c.name}</div>
              <div className="detail">{c.detail}</div>
            </div>
          </div>
        ))}
      </div>

      {result.failureReasons.length > 0 && (
        <div className="reasons">
          <h4>Why this sample failed</h4>
          <ul>
            {result.failureReasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="hint" style={{ marginTop: 14 }}>
        Model {result.modelId} v{result.modelVersion} &middot; Criteria {result.criteriaId} v
        {result.criteriaVersion} &middot; Audit {auditId} &middot; Recorded {new Date(
          result.evaluatedAt
        ).toLocaleString()}
      </div>
    </div>
  );
}

interface AuditRecord {
  auditId: string;
  user: string;
  sampleId: string;
  determination: "PASS" | "FAIL";
  modelVersion: string;
  criteriaVersion: string;
  validationTimestamp: string;
}

function Audit() {
  const [term, setTerm] = useState("");
  const [records, setRecords] = useState<AuditRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await fetch(`/api/audit?term=${encodeURIComponent(term)}`);
    const d = await r.json();
    setLoading(false);
    setRecords(d.records || []);
  }, [term]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="card">
      <div className="searchrow">
        <input
          className="input"
          placeholder="Search audit by Sample ID, user, or result"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && load()}
        />
        <button className="btn ghost" onClick={load} disabled={loading}>
          Search
        </button>
      </div>
      {records.length === 0 ? (
        <div className="hint">No validation events recorded yet. Run a validation to populate the trail.</div>
      ) : (
        <table className="audit" style={{ marginTop: 16 }}>
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Sample</th>
              <th>User</th>
              <th>Model</th>
              <th>Criteria</th>
              <th>Result</th>
              <th>Report</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.auditId}>
                <td>{new Date(r.validationTimestamp).toLocaleString()}</td>
                <td>{r.sampleId}</td>
                <td>{r.user}</td>
                <td>v{r.modelVersion}</td>
                <td>v{r.criteriaVersion}</td>
                <td>
                  <span className={`tag ${r.determination === "PASS" ? "pass" : "fail"}`}>
                    {r.determination}
                  </span>
                </td>
                <td>
                  <a href={`/api/report?auditId=${r.auditId}`} target="_blank" rel="noreferrer">
                    PDF
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Criteria({ session }: { session: Session }) {
  const [criteria, setCriteria] = useState<ValidationCriteria[]>([]);
  const [edits, setEdits] = useState<Record<string, Partial<ValidationCriteria>>>({});
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const r = await fetch("/api/criteria");
    const d = await r.json();
    setCriteria(d.criteria || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const isAdmin = session.role === "admin";

  const save = async (methodCode: string) => {
    setMsg("");
    const patch = edits[methodCode] || {};
    const r = await fetch("/api/criteria", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ methodCode, ...patch }),
    });
    const d = await r.json();
    if (!r.ok) return setMsg(d.error || "Update failed.");
    setMsg(`Saved ${methodCode} (now v${d.criteria.version}).`);
    setEdits((e) => ({ ...e, [methodCode]: {} }));
    load();
  };

  const numFields: [keyof ValidationCriteria, string][] = [
    ["tValue", "t value"],
    ["rollingWindow", "Rolling window"],
    ["minAgreeInWindow", "Min. agree in window"],
    ["outlierStdResidual", "Outlier std. residual"],
    ["maxAbsDifference", "Max |difference| (Vol%)"],
  ];

  return (
    <div className="card">
      <div className="section-title" style={{ marginTop: 0 }}>
        Method acceptance criteria
      </div>
      <div className="hint">
        Limits are stored as data, not code. {isAdmin ? "You can edit and save them here." : "Administrators can edit these."}
      </div>
      {msg && <div className="error" style={{ color: "var(--green)", background: "var(--green-soft)", borderColor: "#bfe9cf" }}>{msg}</div>}

      {criteria.map((c) => (
        <div key={c.methodCode} style={{ marginTop: 18, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <strong>{c.methodCode}</strong> <span className="muted">v{c.version}</span>
              <div className="detail muted" style={{ fontSize: 13 }}>
                {c.description}
              </div>
            </div>
            {isAdmin && (
              <button className="btn pink" onClick={() => save(c.methodCode)} style={{ padding: "8px 14px" }}>
                Save
              </button>
            )}
          </div>
          <div className="crit-edit">
            {numFields.map(([key, label]) => (
              <FieldRow
                key={String(key)}
                label={label}
                value={(edits[c.methodCode]?.[key] ?? c[key]) as number | null}
                disabled={!isAdmin}
                onChange={(v) =>
                  setEdits((e) => ({
                    ...e,
                    [c.methodCode]: { ...e[c.methodCode], [key]: v },
                  }))
                }
              />
            ))}
          </div>
          <div className="hint">
            Last updated by {c.updatedBy} on {new Date(c.updatedAt).toLocaleString()}
          </div>
        </div>
      ))}
    </div>
  );
}

function FieldRow({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number | null | undefined;
  disabled: boolean;
  onChange: (v: number | null) => void;
}) {
  return (
    <>
      <label>{label}</label>
      <input
        type="number"
        step="any"
        disabled={disabled}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
      />
    </>
  );
}
