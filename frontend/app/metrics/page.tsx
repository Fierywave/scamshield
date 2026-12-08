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

  const pct = (value: any) => value == null || !Number.isFinite(Number(value)) ? "n/a" : (Number(value) * 100).toFixed(1) + "%";
  const barWidth = (value: any) => value == null || !Number.isFinite(Number(value)) ? "0%" : Math.max(0, Math.min(100, Number(value) * 100)) + "%";
  const patterns = data?.by_pattern ?? [];
  const maxFraud = Math.max(1, ...patterns.map((item: any) => Number(item.fraud) || 0));
  const reportTotal = Object.values(data?.reports ?? {}).reduce((sum: number, value: any) => sum + Number(value || 0), 0);
  const caseTotal = Object.values(data?.cases ?? {}).reduce((sum: number, value: any) => sum + Number(value || 0), 0);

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
              ["Scored", data.transactions.total, "Total simulated transactions evaluated by the risk engine."],
              ["Labelled", String(data.transactions.labelled) + " / " + String(data.transactions.total), "Only labelled simulation events are used to calculate precision, recall and false-positive rate."],
              ["Flagged", data.transactions.flagged, "Transactions marked as risky by the model or rules."],
              ["Precision", pct(data.transactions.precision), "Of all flagged transactions, the share that were actually fraud."],
              ["Recall", pct(data.transactions.recall), "Of all actual fraud events, the share the system detected."],
              ["False-positive rate", pct(data.transactions.false_positive_rate), "Of legitimate transactions, the share incorrectly flagged."],
              ["p99 latency", data.transactions.p99_ms == null ? "n/a" : Number(data.transactions.p99_ms).toFixed(1) + " ms", "99% of measured transaction events had a scoring latency at or below this value."],
            ].map(([label, value, help]) => (
              <div className="card" key={String(label)}>
                <div className="stat-label">{label}</div>
                <div className="stat-value">{value}</div>
                <p className="metric-card-help">{help}</p>
              </div>
            ))}
          </div>
          <section className="panel metric-performance">
            <div className="metric-section-heading"><div><h2>Detection quality</h2><p className="muted">A visual comparison of the key classification rates.</p></div></div>
            {[
              { label: "Precision", value: data.transactions.precision, detail: "How many flagged transactions were actually fraud." },
              { label: "Recall", value: data.transactions.recall, detail: "How much of the actual fraud was detected." },
              { label: "False-positive rate", value: data.transactions.false_positive_rate, detail: "How often legitimate transactions were incorrectly flagged." },
            ].map((metric) => (
              <div className="metric-bar-row" key={metric.label}>
                <div className="metric-bar-copy"><strong>{metric.label}</strong><span>{pct(metric.value)}</span></div>
                <div className="metric-bar-track"><div className={"metric-bar-fill " + (metric.label === "False-positive rate" ? "metric-bar-warning" : "")} style={{ width: barWidth(metric.value) }} /></div>
                <p>{metric.detail}</p>
              </div>
            ))}
          </section>
          <section className="panel metric-guide">
            <h2>How to interpret the metrics</h2>
            <div className="metric-guide-grid">
              <div><strong>Precision</strong><p>Higher precision means fewer legitimate transactions are incorrectly flagged among the alerts.</p></div>
              <div><strong>Recall</strong><p>Higher recall means fewer actual fraud events are missed.</p></div>
              <div><strong>False-positive rate</strong><p>Lower is better. It measures how often legitimate transactions are incorrectly flagged.</p></div>
              <div><strong>p99 latency</strong><p>The 99th-percentile response time: 99 out of 100 scoring requests were no slower than this value.</p></div>
            </div>
            <p className="muted metric-caveat">These metrics depend on the available labeled simulated events. Treat them as project evaluation data, not evidence of real-world banking performance.</p>
          </section>
          <section className="panel metric-pattern-panel">
            <div className="metric-section-heading"><div><h2>Fraud pattern performance</h2><p className="muted">Detected events compared with all labeled fraud events in each pattern.</p></div></div>
            {!patterns.length ? <div className="empty-state">No labeled fraud events to evaluate yet.</div> :
              <div className="pattern-chart">
                {patterns.map((pattern: any) => (
                  <div className="pattern-row" key={pattern.pattern}>
                    <div className="pattern-row-heading"><strong>{String(pattern.pattern).replaceAll("_", " ")}</strong><span>{pattern.caught} / {pattern.fraud} caught · {pct(pattern.recall)} recall</span></div>
                    <div className="pattern-bar-track"><div className="pattern-bar-fill" style={{ width: Math.max(0, Math.min(100, (Number(pattern.fraud) / maxFraud) * 100)) + "%" }}><span className="pattern-caught-fill" style={{ width: barWidth(pattern.recall) }} /></div></div>
                  </div>
                ))}
                <p className="metric-chart-note">Full bar length represents fraud-event volume relative to the largest pattern; the brighter segment represents the events caught.</p>
              </div>
            }
            {patterns.length > 0 && <div className="transaction-table-wrap"><table><thead><tr><th>Pattern</th><th>Fraud events</th><th>Caught</th><th>Recall</th></tr></thead><tbody>{patterns.map((pattern: any) => <tr key={pattern.pattern}><td>{pattern.pattern}</td><td>{pattern.fraud}</td><td>{pattern.caught}</td><td>{pct(pattern.recall)}</td></tr>)}</tbody></table></div>}
          </section>
          <div className="metric-outcome-grid">
            <section className="panel">
              <div className="metric-section-heading"><div><h2>Report outcomes</h2><p className="muted">{reportTotal} reports in total</p></div></div>
              {Object.entries(data.reports ?? {}).length === 0 ? <div className="empty-state">No report outcomes yet.</div> :
                Object.entries(data.reports).map(([key, value]) => <div className="outcome-row" key={key}><span>{key}</span><strong>{String(value)}</strong></div>)}
            </section>
            <section className="panel">
              <div className="metric-section-heading"><div><h2>Case statuses</h2><p className="muted">{caseTotal} cases in total</p></div></div>
              {Object.entries(data.cases ?? {}).length === 0 ? <div className="empty-state">No cases yet.</div> :
                Object.entries(data.cases).map(([key, value]) => <div className="outcome-row" key={key}><span>{key.replaceAll("_", " ")}</span><strong>{String(value)}</strong></div>)}
            </section>
          </div>
        </>
      }
    </>
  );
}