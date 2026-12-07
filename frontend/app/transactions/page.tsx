"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type Transaction = {
  id: number;
  user_id: string | number;
  amount: number | string;
  pattern: string | null;
  is_fraud: boolean | number;
  ml_prob: number | string | null;
  rule_hit: boolean | number;
  reasons: string | string[] | null;
};

function getRisk(row: Transaction) {
  const probability = Number(row.ml_prob ?? 0);
  if (Boolean(row.rule_hit) || probability >= 0.7) return { label: "High", className: "risk-high" };
  if (probability >= 0.4) return { label: "Medium", className: "risk-medium" };
  return { label: "Low", className: "risk-low" };
}

function getReasons(value: Transaction["reasons"]): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (!value) return [];
  const raw = String(value).trim();
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    if (typeof parsed === "string") return [parsed];
  } catch {
    // The API may return a plain-text reason rather than JSON.
  }
  return [raw];
}

export default function Transactions() {
  const [rows, setRows] = useState<Transaction[]>([]);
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
      .then((data) => setRows(Array.isArray(data) ? data : []))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load transactions"))
      .finally(() => setLoading(false));
  }, []);

  const highRiskCount = rows.filter((row) => getRisk(row).label === "High").length;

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
      <div className="transaction-summary">
        <div className="transaction-summary-card">
          <span className="transaction-summary-label">Flagged transactions</span>
          <strong>{rows.length}</strong>
        </div>
        <div className="transaction-summary-card">
          <span className="transaction-summary-label">High risk</span>
          <strong className="risk-summary-value">{highRiskCount}</strong>
        </div>
        <p className="transaction-risk-note">Risk level is derived from the model probability and rule-hit signal. A rule hit is marked High for review.</p>
      </div>
      <section className="panel">
        <div className="page-heading">
          <h2>Flagged activity</h2>
          <span className="status-pill">{rows.length} flagged</span>
        </div>
        {loading ? <div className="empty-state">Loading transactions…</div> :
          rows.length === 0 ? <div className="empty-state">No flagged transactions found.</div> :
          <div className="transaction-table-wrap">
            <table className="transaction-table">
              <thead><tr><th>Risk</th><th>User</th><th>Amount</th><th>Pattern</th><th>ML probability</th><th>Rule hit</th><th>Why flagged</th><th>Fraud label</th></tr></thead>
              <tbody>{rows.map((row) => {
                const risk = getRisk(row);
                const probability = Number(row.ml_prob ?? 0);
                const reasons = getReasons(row.reasons);
                return (
                  <tr key={row.id}>
                    <td><span className={"risk-badge " + risk.className}>{risk.label}</span></td>
                    <td>{row.user_id ?? "—"}</td>
                    <td>₹{Number(row.amount ?? 0).toLocaleString("en-IN")}</td>
                    <td>{row.pattern || "—"}</td>
                    <td>
                      <div className="probability-cell">
                        <strong>{Number.isFinite(probability) ? (probability * 100).toFixed(1) + "%" : "—"}</strong>
                        {Number.isFinite(probability) && <span className="probability-track"><span style={{ width: Math.max(0, Math.min(100, probability * 100)) + "%" }} /></span>}
                      </div>
                    </td>
                    <td><span className={Boolean(row.rule_hit) ? "signal-yes" : "signal-no"}>{Boolean(row.rule_hit) ? "Triggered" : "No"}</span></td>
                    <td><div className="transaction-reasons">{reasons.length ? <ul>{reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul> : "No reason details supplied"}</div></td>
                    <td><span className={Boolean(row.is_fraud) ? "fraud-label fraud-yes" : "fraud-label fraud-no"}>{Boolean(row.is_fraud) ? "Fraud" : "Not fraud"}</span></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        }
      </section>
    </>
  );
}
