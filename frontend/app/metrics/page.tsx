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
                <p className="metric-card-help">
                  {String(label) === "Scored" && "Total simulated transactions evaluated by the risk engine."}
                  {String(label) === "Flagged" && "Transactions marked as risky by the model or rules."}
                  {String(label) === "Precision" && "Of all flagged transactions, the share that were actually fraud."}
                  {String(label) === "Recall" && "Of all actual fraud events, the share the system detected."}
                  {String(label) === "False-positive rate" && "Of legitimate transactions, the share incorrectly flagged."}
                  {String(label) === "p99 latency" && "99% of scoring requests completed within this time."}
                </p>
              </div>
            ))}
          </div>
          <section className="panel metric-guide">
            <h2>How to read these metrics</h2>
            <div className="metric-guide-grid">
              <div><strong>Precision</strong><p>Higher precision means fewer legitimate transactions are incorrectly flagged among the alerts.</p></div>
              <div><strong>Recall</strong><p>Higher recall means fewer actual fraud events are missed.</p></div>
              <div><strong>False-positive rate</strong><p>Lower is better. It measures how often legitimate transactions are incorrectly flagged.</p></div>
              <div><strong>p99 latency</strong><p>The 99th-percentile response time: 99 out of 100 scoring requests were no slower than this value.</p></div>
            </div>
            <p className="muted metric-caveat">These metrics depend on the available labeled simulated events. Treat them as project evaluation data, not evidence of real-world banking performance.</p>
          </section>
          <section className="panel" style={{ marginTop: 16 }}>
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