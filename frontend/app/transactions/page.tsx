"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type Transaction = {
  id: number;
  user_id: string | number;
  amount: number | string;
  ml_prob: number | string | null;
  rule_hit: boolean | number;
  reasons: string | string[] | null;
  scored_at: string;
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
  } catch {}
  return [raw];
}

export default function Transactions() {
  const [rows, setRows] = useState<Transaction[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [userId, setUserId] = useState("1001");
  const [amount, setAmount] = useState("");
  const [payee, setPayee] = useState("");

  async function loadTransactions() {
    const response = await fetch(API + "/transactions/flagged", {
      headers: { Authorization: "Bearer " + localStorage.getItem("token") },
    });
    if (response.status === 401) {
      localStorage.removeItem("token");
      window.location.assign("/login");
      throw new Error("Your session expired. Please sign in again.");
    }
    if (!response.ok) throw new Error("Transactions unavailable (" + response.status + ")");
    const data = await response.json();
    setRows(Array.isArray(data) ? data : []);
  }

  useEffect(() => {
    loadTransactions()
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load transactions"))
      .finally(() => setLoading(false));
  }, []);

  async function submitTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      const response = await fetch(API + "/transactions/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + localStorage.getItem("token"),
        },
        body: JSON.stringify({ user_id: Number(userId), amount: Number(amount), payee: payee.trim() }),
      });
      if (response.status === 401) {
        localStorage.removeItem("token");
        window.location.assign("/login");
        return;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Could not submit transaction");
      setNotice("Transaction accepted and queued for risk scoring. Refresh the flagged list in a few seconds.");
      setAmount("");
      setPayee("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit transaction");
    } finally {
      setSubmitting(false);
    }
  }

  const highRiskCount = rows.filter((row) => getRisk(row).label === "High").length;

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="nav-label">RISK ENGINE / TRANSACTIONS</div>
          <h1>Transaction monitor</h1>
          <p className="page-subtitle">Submit a sample transaction and review the risk engine's assessment.</p>
        </div>
        <div className="page-nav-actions">
          <Link className="page-nav-link" href="/dashboard"><span aria-hidden="true">←</span> Dashboard</Link>
          <Link className="page-nav-link page-nav-link-primary" href="/metrics">View metrics <span aria-hidden="true">→</span></Link>
        </div>
      </div>
      <p className="muted">Demo input only. These are simulated transactions, not live bank or UPI transactions.</p>

      <section className="panel">
        <div className="page-heading">
          <div><h2>Submit a transaction</h2><p className="muted">The event enters the Redis stream and is scored by the transaction worker.</p></div>
        </div>
        <form onSubmit={submitTransaction} className="transaction-input-form">
          <label className="form-field">
            <span>User ID</span>
            <input type="number" min="1" required value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="e.g. 1001" />
          </label>
          <label className="form-field">
            <span>Amount (₹)</span>
            <input type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 25000" />
          </label>
          <label className="form-field">
            <span>Payee / receiver</span>
            <input type="text" minLength={2} maxLength={120} required value={payee} onChange={(e) => setPayee(e.target.value)} placeholder="e.g. New merchant" />
          </label>
          <button type="submit" disabled={submitting}>{submitting ? "Submitting…" : "Submit for risk scoring →"}</button>
        </form>
        {notice && <p className="success-text" role="status">{notice}</p>}
        {error && <p className="error-text" role="alert">{error}</p>}
      </section>

      <div className="transaction-summary">
        <div className="transaction-summary-card"><span className="transaction-summary-label">Flagged transactions</span><strong>{rows.length}</strong></div>
        <div className="transaction-summary-card"><span className="transaction-summary-label">High risk</span><strong className="risk-summary-value">{highRiskCount}</strong></div>
        <p className="transaction-risk-note">Risk level is derived from model probability and rule-hit signals. Submitted transactions appear here only if flagged.</p>
      </div>
      <section className="panel">
        <div className="page-heading"><h2>Flagged activity</h2><button type="button" onClick={() => { setLoading(true); loadTransactions().catch((err) => setError(err instanceof Error ? err.message : "Could not refresh transactions")).finally(() => setLoading(false)); }}>Refresh</button></div>
        {loading ? <div className="empty-state">Loading transactions…</div> :
          rows.length === 0 ? <div className="empty-state">No flagged transactions found yet.</div> :
          <div className="transaction-table-wrap">
            <table className="transaction-table">
              <thead><tr><th>Risk</th><th>User</th><th>Amount</th><th>ML probability</th><th>Rule hit</th><th>Why flagged</th><th>Scored at</th></tr></thead>
              <tbody>{rows.map((row) => {
                const risk = getRisk(row);
                const probability = Number(row.ml_prob ?? 0);
                const reasons = getReasons(row.reasons);
                return <tr key={row.id}>
                  <td><span className={"risk-badge " + risk.className}>{risk.label}</span></td>
                  <td>{row.user_id ?? "—"}</td>
                  <td>₹{Number(row.amount ?? 0).toLocaleString("en-IN")}</td>
                  <td><div className="probability-cell"><strong>{Number.isFinite(probability) ? (probability * 100).toFixed(1) + "%" : "—"}</strong>{Number.isFinite(probability) && <span className="probability-track"><span style={{ width: Math.max(0, Math.min(100, probability * 100)) + "%" }} /></span>}</div></td>
                  <td><span className={Boolean(row.rule_hit) ? "signal-yes" : "signal-no"}>{Boolean(row.rule_hit) ? "Triggered" : "No"}</span></td>
                  <td><div className="transaction-reasons">{reasons.length ? <ul>{reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul> : "No reason details supplied"}</div></td>
                  <td>{row.scored_at ? new Date(row.scored_at).toLocaleString("en-IN") : "—"}</td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        }
      </section>
    </>
  );
}
