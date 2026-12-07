"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function get(path: string) {
  const response = await fetch(API + path, {
    headers: { Authorization: "Bearer " + localStorage.getItem("token") },
  });
  if (response.status === 401) {
    localStorage.removeItem("token");
    window.location.assign("/login");
    throw new Error("Your session expired. Please sign in again.");
  }
  if (!response.ok) throw new Error("Dashboard data unavailable (" + response.status + ")");
  return response.json();
}

function percentage(value: unknown) {
  const number = Number(value);
  return value == null || !Number.isFinite(number) ? "n/a" : (number * 100).toFixed(1) + "%";
}

export default function Dashboard() {
  const [metrics, setMetrics] = useState<any>(null);
  const [cases, setCases] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([get("/metrics"), get("/cases")])
      .then(([metricData, caseData]) => {
        setMetrics(metricData);
        setCases(Array.isArray(caseData) ? caseData : []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load dashboard"))
      .finally(() => setLoading(false));
  }, []);

  const count = (status: string) => cases.filter((item) => item.status === status).length;
  const reports = Object.values(metrics?.reports ?? {}).reduce((sum: number, value: any) => sum + Number(value || 0), 0);
  const stats = [
    { label: "Total cases", value: cases.length, detail: "Cases created from flagged reports", href: "/cases" },
    { label: "Under review", value: count("under_review"), detail: "Cases awaiting analyst decisions", href: "/cases?status=under_review" },
    { label: "Confirmed scams", value: count("confirmed"), detail: "Cases marked as confirmed", href: "/cases?status=confirmed" },
    { label: "Flagged transactions", value: metrics?.transactions?.flagged ?? "—", detail: "Simulated transaction events flagged", href: "/transactions" },
  ];

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="nav-label" style={{ margin: "0 0 8px" }}>THREAT INTELLIGENCE / OVERVIEW</div>
          <h1>Welcome back, Analyst</h1>
          <p className="page-subtitle">Monitor threats, review cases, and protect users from digital fraud.</p>
        </div>
        <span className="status-pill">● Workspace</span>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="dashboard-stats-grid">
        {stats.map((stat) => (
          <Link className="dashboard-stat-card" href={stat.href} key={stat.label}>
            <span className="stat-label">{stat.label}</span>
            <strong>{loading ? "…" : stat.value}</strong>
            <span className="dashboard-stat-detail">{stat.detail}</span>
            <span className="dashboard-stat-link">View details →</span>
          </Link>
        ))}
      </div>
      <div className="dashboard-insight-grid">
        <section className="panel dashboard-model-panel">
          <div className="metric-section-heading"><div><h2>Model performance</h2><p className="muted">Current evaluation metrics from simulated transaction events</p></div><Link href="/metrics">Full metrics →</Link></div>
          <div className="dashboard-model-metrics">
            <div><span>Precision</span><strong>{loading ? "…" : percentage(metrics?.transactions?.precision)}</strong></div>
            <div><span>Recall</span><strong>{loading ? "…" : percentage(metrics?.transactions?.recall)}</strong></div>
            <div><span>Reports analyzed</span><strong>{loading ? "…" : reports}</strong></div>
          </div>
          <p className="dashboard-data-note">These figures describe the project's simulated and labeled data, not live banking activity or real-world fraud detection performance.</p>
        </section>
        <section className="panel dashboard-status-panel">
          <div className="metric-section-heading"><div><h2>Case status</h2><p className="muted">Current investigation workload</p></div><Link href="/cases">Open cases →</Link></div>
          {loading ? <div className="empty-state">Loading case statuses…</div> : cases.length === 0 ? <div className="empty-state">No cases recorded yet.</div> :
            <div className="dashboard-status-list">
              <div><span className="case-status-dot status-review-dot" />Under review<strong>{count("under_review")}</strong></div>
              <div><span className="case-status-dot status-confirmed-dot" />Confirmed<strong>{count("confirmed")}</strong></div>
              <div><span className="case-status-dot status-rejected-dot" />Rejected<strong>{count("rejected")}</strong></div>
            </div>
          }
        </section>
      </div>
      <div className="dashboard-lower-grid">
        <section className="panel">
          <div className="page-heading">
            <div><h2>Cases with most reports</h2><p className="page-subtitle">Cases ranked by the number of linked reports</p></div>
            <Link href="/cases">View all →</Link>
          </div>
          {loading ? <div className="empty-state">Loading cases…</div> :
            cases.length === 0 ? <div className="empty-state">No cases recorded yet. <Link href="/">Analyze content</Link> to create a report.</div> : (
              <div className="transaction-table-wrap"><table>
                <thead><tr><th>Case</th><th>Reports</th><th>Max score</th><th>Status</th></tr></thead>
                <tbody>{cases.slice(0, 6).map((item) => {
                  const score = Number(item.max_score);
                  return <tr key={item.id}>
                    <td><Link href={"/cases?id=" + item.id} aria-label={"Open case " + item.id}>#{item.id}</Link></td>
                    <td>{item.reports}</td>
                    <td>{Number.isFinite(score) ? Math.round(score * 100) + "/100" : "—"}</td>
                    <td><span className="status-pill">{String(item.status).replaceAll("_", " ")}</span></td>
                  </tr>;
                })}</tbody>
              </table></div>
            )
          }
        </section>
        <section className="panel">
          <h2>Quick actions</h2>
          <div className="dashboard-quick-actions">
            <Link href="/">⌕ <span><strong>Analyze content</strong><small>Check a message or URL</small></span><b>→</b></Link>
            <Link href="/cases">▤ <span><strong>Review cases</strong><small>Investigate linked reports</small></span><b>→</b></Link>
            <Link href="/transactions">⇄ <span><strong>Flagged transactions</strong><small>Inspect risk signals</small></span><b>→</b></Link>
            <Link href="/audit">◷ <span><strong>Audit activity</strong><small>Review analyst actions</small></span><b>→</b></Link>
          </div>
        </section>
      </div>
    </>
  );
}