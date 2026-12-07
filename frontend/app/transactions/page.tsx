"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function Transactions() {
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(API + "/transactions/flagged", {
      headers: { Authorization: "Bearer " + localStorage.getItem("token") },
    })
      .then((response) => {
        if (response.status === 401) {
          localStorage.removeItem("token");
          window.location.assign("/login");
          throw new Error("Your session expired. Please sign in again.");
        }
        if (!response.ok) throw new Error("Transactions unavailable (" + response.status + ")");
        return response.json();
      })
      .then(setRows)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load transactions"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="nav-label">RISK ENGINE / TRANSACTIONS</div>
          <h1>Flagged transactions</h1>
          <p className="page-subtitle">Transactions identified by model predictions or risk rules.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/dashboard">← Dashboard</Link>
          <Link href="/metrics">View metrics →</Link>
        </div>
      </div>
      <p className="muted">Transaction events are simulated for this project; they are not live bank transactions.</p>
      {error && <p className="error-text" role="alert">{error}</p>}
      <section className="panel">
        <div className="page-heading">
          <h2>Flagged activity</h2>
          <span className="status-pill">{rows.length} flagged</span>
        </div>
        {loading ? <div className="empty-state">Loading transactions…</div> :
          rows.length === 0 ? <div className="empty-state">No flagged transactions found.</div> :
          <table>
            <thead><tr><th>User</th><th>Amount</th><th>Pattern</th><th>ML probability</th><th>Rule hit</th><th>Reason</th><th>Fraud label</th></tr></thead>
            <tbody>{rows.map((row) => (
              <tr key={row.id}>
                <td>{row.user_id}</td>
                <td>₹{Number(row.amount).toLocaleString("en-IN")}</td>
                <td>{row.pattern}</td>
                <td>{Number(row.ml_prob).toFixed(2)}</td>
                <td>{row.rule_hit ? "Yes" : "No"}</td>
                <td>{row.reasons || "—"}</td>
                <td>{row.is_fraud ? "Yes" : "No"}</td>
              </tr>
            ))}</tbody>
          </table>
        }
      </section>
    </>
  );
}