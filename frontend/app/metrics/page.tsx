"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function Metrics() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(API + "/metrics", {
      headers: { Authorization: "Bearer " + localStorage.getItem("token") },
    })
      .then((response) => {
        if (response.status === 401) {
          localStorage.removeItem("token");
          window.location.assign("/login");
          throw new Error("Your session expired. Please sign in again.");
        }
        if (!response.ok) throw new Error("Metrics unavailable (" + response.status + ")");
        return response.json();
      })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load metrics"))
      .finally(() => setLoading(false));
  }, []);

  const pct = (value: any) => value == null ? "n/a" : (value * 100).toFixed(1) + "%";

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="nav-label">INTELLIGENCE / PERFORMANCE</div>
          <h1>Model metrics</h1>
          <p className="page-subtitle">Monitor transaction scoring quality and report outcomes.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/dashboard">← Dashboard</Link>
          <Link href="/transactions">Flagged transactions →</Link>
        </div>
      </div>
      <p className="muted">Transaction metrics are based on simulated stream events, not live bank data.</p>
      {error && <p className="error-text" role="alert">{error}</p>}
      {loading ? <section className="panel"><div className="empty-state">Loading metrics…</div></section> :
        data && <>
          <div className="stats-grid">
            {[
              ["Scored", data.transactions.total],
              ["Flagged", data.transactions.flagged],
              ["Precision", pct(data.transactions.precision)],
              ["Recall", pct(data.transactions.recall)],
              ["False-positive rate", pct(data.transactions.false_positive_rate)],
              ["p99 latency", data.transactions.p99_ms == null ? "n/a" : Number(data.transactions.p99_ms).toFixed(1) + " ms"],
            ].map(([label, value]) => (
              <div className="card" key={String(label)}>
                <div className="stat-label">{label}</div>
                <div className="stat-value">{value}</div>
              </div>
            ))}
          </div>
          <section className="panel">
            <h2>Fraud pattern performance</h2>
            {!data.by_pattern.length ? <div className="empty-state">No labeled fraud events to evaluate yet.</div> :
              <table>
                <thead><tr><th>Pattern</th><th>Fraud events</th><th>Caught</th><th>Recall</th></tr></thead>
                <tbody>{data.by_pattern.map((pattern: any) => (
                  <tr key={pattern.pattern}><td>{pattern.pattern}</td><td>{pattern.fraud}</td><td>{pattern.caught}</td><td>{pct(pattern.recall)}</td></tr>
                ))}</tbody>
              </table>
            }
          </section>
          <section className="panel" style={{ marginTop: 16 }}>
            <h2>Report outcomes</h2>
            {Object.entries(data.reports).map(([key, value]) => (
              <span className="status-pill" key={key} style={{ marginRight: 8 }}>{key}: {String(value)}</span>
            ))}
            <h2>Case statuses</h2>
            {Object.entries(data.cases).map(([key, value]) => (
              <span className="status-pill" key={key} style={{ marginRight: 8 }}>{key.replace("_", " ")}: {String(value)}</span>
            ))}
          </section>
        </>
      }
    </>
  );
}