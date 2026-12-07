"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function Audit() {
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(API + "/audit", {
      headers: { Authorization: "Bearer " + localStorage.getItem("token") },
    })
      .then((response) => {
        if (response.status === 401) {
          localStorage.removeItem("token");
          window.location.assign("/login");
          throw new Error("Your session expired. Please sign in again.");
        }
        if (!response.ok) throw new Error("Audit log unavailable (" + response.status + ")");
        return response.json();
      })
      .then(setRows)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load audit log"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="nav-label">GOVERNANCE / ACTIVITY</div>
          <h1>Audit log</h1>
          <p className="page-subtitle">Review recent analyst actions and case activity.</p>
        </div>
        <Link href="/dashboard">← Dashboard</Link>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <section className="panel">
        <div className="page-heading">
          <h2>Recent activity</h2>
          <span className="status-pill">{rows.length} events</span>
        </div>
        {loading ? <div className="empty-state">Loading audit events…</div> :
          rows.length === 0 ? <div className="empty-state">No audit events found yet.</div> :
          <table>
            <thead><tr><th>Time</th><th>Analyst</th><th>Action</th><th>Case</th><th>Details</th></tr></thead>
            <tbody>{rows.map((row) => (
              <tr key={row.id}>
                <td>{new Date(row.created_at).toLocaleString()}</td>
                <td>{row.user_email || "—"}</td>
                <td>{row.action}</td>
                <td>{row.case_id ? "#" + row.case_id : "—"}</td>
                <td>{row.detail || "—"}</td>
              </tr>
            ))}</tbody>
          </table>
        }
      </section>
    </>
  );
}