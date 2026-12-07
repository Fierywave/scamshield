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

export default function Dashboard() {
  const [metrics, setMetrics] = useState<any>(null);
  const [cases, setCases] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([get("/metrics"), get("/cases")])
      .then(([metricData, caseData]) => { setMetrics(metricData); setCases(caseData); })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load dashboard"))
      .finally(() => setLoading(false));
  }, []);

  const count = (status: string) => cases.filter((item) => item.status === status).length;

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
      <div className="stats-grid">
        {[
          ["Total cases", loading ? "…" : cases.length],
          ["Under review", loading ? "…" : count("under_review")],
          ["Confirmed scams", loading ? "…" : count("confirmed")],
          ["Flagged simulated transactions", loading ? "…" : metrics?.transactions?.flagged ?? "—"],
        ].map(([label, value]) => (
          <div className="card" key={String(label)}>
            <div className="stat-label">{label}</div>
            <div className="stat-value">{value}</div>
            <span className="muted" style={{ fontSize: 12 }}>Recorded project data</span>
          </div>
        ))}
      </div>
      <div className="case-layout">
        <section className="panel">
          <div className="page-heading">
            <div><h2>Recent cases</h2><p className="page-subtitle">Latest reports for analyst review</p></div>
            <Link href="/cases">View all →</Link>
          </div>
          {loading ? <div className="empty-state">Loading recent cases…</div> :
            cases.length === 0 ? <div className="empty-state">No cases recorded yet. <Link href="/">Analyze content</Link> to create a report.</div> : (
              <table>
                <thead><tr><th>Case</th><th>Reports</th><th>Risk</th><th>Status</th></tr></thead>
                <tbody>
                  {cases.slice(0, 6).map((item) => (
                    <tr key={item.id}>
                      <td><Link href={"/cases?id=" + item.id} aria-label={"Open case " + item.id}>#{item.id}</Link></td>
                      <td>{item.reports}</td>
                      <td>{Math.round(item.max_score * 100)}/100</td>
                      <td><span className="status-pill">{item.status.replace("_", " ")}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          }
        </section>
        <section className="panel">
          <h2>Quick actions</h2>
          <div className="form-grid">
            <Link href="/">⌕ Analyze a message or URL →</Link>
            <Link href="/cases">▤ Review cases →</Link>
            <Link href="/transactions">⇄ Review flagged transactions →</Link>
            <Link href="/metrics">▥ View model metrics →</Link>
            <Link href="/audit">◷ Review audit activity →</Link>
          </div>
          <h3>Data note</h3>
          <p className="muted" style={{ fontSize: 12 }}>Transaction scores are generated from simulated events. They do not represent live bank activity.</p>
        </section>
      </div>
    </>
  );
}
