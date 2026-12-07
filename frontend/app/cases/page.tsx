"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type CaseRow = { id: number; status: string; reports: number; max_score: number | null; created_at?: string };
type CaseDetail = {
  id: number;
  status: string;
  created_at?: string;
  shared_evidence: { kind: string; value: string; reports: number }[];
  reports: { id: number; verdict: string; score: number; text: string; reasons: string[]; created_at?: string }[];
};

async function request(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + localStorage.getItem("token"));
  const response = await fetch(API + path, { ...init, headers });
  if (response.status === 401) {
    localStorage.removeItem("token");
    window.location.assign("/login");
    throw new Error("Your session expired. Please sign in again.");
  }
  if (!response.ok) {
    let message = "Request failed (" + response.status + ")";
    try {
      const body = await response.json();
      if (body.detail) message = body.detail;
    } catch {}
    throw new Error(message);
  }
  return response;
}

function statusClass(status: string) {
  if (status === "confirmed") return "case-status-confirmed";
  if (status === "rejected") return "case-status-rejected";
  return "case-status-review";
}

function formatDate(value?: string) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

export default function Cases() {
  const [rows, setRows] = useState<CaseRow[]>([]);
  const [detail, setDetail] = useState<CaseDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  async function load() {
    setError("");
    try {
      const response = await request("/cases");
      const caseRows: CaseRow[] = await response.json();
      setRows(caseRows);
      const requestedId = Number(new URLSearchParams(window.location.search).get("id"));
      if (Number.isInteger(requestedId) && requestedId > 0 && caseRows.some((row) => row.id === requestedId)) {
        await openCase(requestedId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load cases");
    } finally {
      setLoading(false);
    }
  }

  async function openCase(id: number) {
    setError("");
    try {
      const response = await request("/cases/" + id);
      setDetail(await response.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load case");
    }
  }

  async function changeStatus(status: string) {
    if (!detail || saving) return;
    setSaving(true);
    setError("");
    try {
      await request("/cases/" + detail.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const response = await request("/cases");
      const updatedRows: CaseRow[] = await response.json();
      setRows(updatedRows);
      await openCase(detail.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update case");
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => { load(); }, []);

  const count = (status: string) => rows.filter((row) => row.status === status).length;
  const filteredRows = rows.filter((row) => {
    const matchesSearch = String(row.id).includes(search.trim().replace(/^#/, ""));
    const matchesStatus = statusFilter === "all" || row.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="nav-label">INVESTIGATIONS / CASES</div>
          <h1>Case management</h1>
          <p className="page-subtitle">Review linked reports, inspect evidence, and record analyst decisions.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/dashboard">← Dashboard</Link>
          <Link href="/">Open analyzer →</Link>
        </div>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="stats-grid">
        {[
          ["Total cases", rows.length, "case-status-total"],
          ["Under review", count("under_review"), "case-status-review"],
          ["Confirmed", count("confirmed"), "case-status-confirmed"],
          ["Rejected", count("rejected"), "case-status-rejected"],
        ].map(([label, value, className]) => (
          <div className="card case-stat-card" key={String(label)}>
            <div className="stat-label">{label}</div>
            <div className={"stat-value " + className}>{value}</div>
          </div>
        ))}
      </div>
      <div className="case-layout">
        <section className="panel">
          <h2>Cases <span className="case-list-count">{filteredRows.length}</span></h2>
          <div className="case-filters">
            <label className="case-search-label" htmlFor="case-search">Search by case ID</label>
            <input id="case-search" type="search" placeholder="e.g. 104 or #104" value={search} onChange={(event) => setSearch(event.target.value)} />
            <label className="case-search-label" htmlFor="case-status">Filter by status</label>
            <select id="case-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">All statuses</option>
              <option value="under_review">Under review</option>
              <option value="confirmed">Confirmed</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          {loading ? <div className="empty-state">Loading cases…</div> :
            rows.length === 0 ? <div className="empty-state">No cases yet. <Link href="/">Analyze a message or URL</Link> to create a report.</div> :
            filteredRows.length === 0 ? <div className="empty-state">No cases match your search and status filter. <button onClick={() => { setSearch(""); setStatusFilter("all"); }}>Clear filters</button></div> :
            filteredRows.map((row) => {
              const score = Number(row.max_score);
              return (
                <button
                  key={row.id}
                  className={"case-item " + (detail?.id === row.id ? "selected" : "")}
                  onClick={() => openCase(row.id)}
                  style={{ width: "100%", textAlign: "left" }}
                  aria-pressed={detail?.id === row.id}
                >
                  <div className="case-item-heading"><strong>Case #{row.id}</strong><span className={"case-status-tag " + statusClass(row.status)}>{row.status.replaceAll("_", " ")}</span></div>
                  <p>{row.reports} linked report(s) · {Number.isFinite(score) ? "Risk " + Math.round(score * 100) + "/100" : "Risk unavailable"}</p>
                  <span className="case-item-date">{formatDate(row.created_at)}</span>
                </button>
              );
            })
          }
        </section>
        <section className="panel case-detail-panel">
          {!detail ? (
            <div className="empty-state">Select a case to inspect its evidence and reports.</div>
          ) : (
            <>
              <div className="page-heading">
                <div><div className="nav-label">CASE DETAILS</div><h2>Case #{detail.id}</h2><p className="page-subtitle">Created {formatDate(detail.created_at)}</p></div>
                <span className={"case-status-tag " + statusClass(detail.status)}>{detail.status.replaceAll("_", " ")}</span>
              </div>
              <div className="case-decision-panel">
                <div><strong>Analyst decision</strong><p>Update the investigation status when your review is complete.</p></div>
                <div className="case-decision-actions">
                  {["under_review", "confirmed", "rejected"].map((status) => (
                    <button className={detail.status === status ? "case-decision-active" : "case-decision-button"} key={status} onClick={() => changeStatus(status)} disabled={saving || detail.status === status}>
                      {saving && detail.status !== status ? "Saving…" : status.replaceAll("_", " ")}
                    </button>
                  ))}
                </div>
              </div>
              <div className="case-evidence-section">
                <h3>Shared evidence <span className="case-list-count">{detail.shared_evidence.length}</span></h3>
                {!detail.shared_evidence.length ? <p className="muted">No shared evidence between reports.</p> :
                  <div className="evidence-list">{detail.shared_evidence.map((item) => <div className="evidence-item" key={item.kind + item.value}><span className="evidence-kind">{item.kind}</span><strong>{item.value}</strong><small>Appears in {item.reports} reports</small></div>)}</div>
                }
              </div>
              <div className="case-evidence-section">
                <h3>Linked reports <span className="case-list-count">{detail.reports.length}</span></h3>
                {detail.reports.map((report) => (
                  <div className="report-card case-report-card" key={report.id}>
                    <div className="case-report-heading"><strong>Report #{report.id}</strong><span className={"case-verdict-tag " + (report.verdict === "scam" ? "case-verdict-scam" : report.verdict === "suspicious" ? "case-verdict-suspicious" : "case-verdict-safe")}>{report.verdict}</span><span className="case-report-score">Risk {Math.round(Number(report.score) * 100)}/100</span></div>
                    <p className="case-report-date">{formatDate(report.created_at)}</p>
                    <p className="case-report-text">{report.text}</p>
                    {report.reasons?.length > 0 && <ul>{report.reasons.map((reason, index) => <li key={report.id + "-" + index}>{reason}</li>)}</ul>}
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 18 }}><Link href="/">Analyze another message →</Link></div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
